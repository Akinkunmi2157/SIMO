// Data layer: every call to Supabase (sign-in, tables, database functions, live updates) goes through here
import { createClient } from "@supabase/supabase-js";
import cfg from "../config";

// Supabase sign-in errors in plain language. The original code is kept for the sign-in page.
function authError(error) {
  const text = String(error.message || "").toLowerCase();
  const byCode = {
    otp_expired: "That code is wrong or has expired. Check it, or request a new one.",
    invalid_credentials: "Incorrect email or password.",
    email_not_confirmed: "Please confirm your email first.",
    same_password: "Choose a password different from your old one.",
    weak_password: "That password is too weak. Try a longer one.",
    user_already_exists: "This email already has an account. Sign in or reset your password.",
    over_email_send_rate_limit: "Too many emails requested. Please wait a few minutes and try again.",
    over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
    email_address_not_authorized: "We couldn't send the email. Please try again later.",
  };
  const msg = byCode[error.code]
    || (text.includes("error sending") ? byCode.email_address_not_authorized : "")
    || (text.includes("fetch") ? "No connection. Check your internet and try again." : "")
    || error.message || "Something went wrong. Please try again.";
  return Object.assign(new Error(msg), { code: error.code });
}

// ------------------------------------------------------------ Supabase
function SupabaseDB() {
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    async signUp({ email, password, full_name, role }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name, role }, emailRedirectTo: window.location.origin } });
      if (error) throw authError(error);
      // For an email that already has a confirmed account, Supabase returns a user with no identities and sends nothing
      const exists = !data.session && data.user?.identities?.length === 0;
      return { exists, needsConfirm: !data.session };
    },
    // Checks the 6-digit code from the email and signs the user in. kind: "signup" | "recovery"
    // "recovery" also triggers PASSWORD_RECOVERY, which opens the "Set a new password" screen.
    async verifyCode(email, token, kind) {
      const { error } = await sb.auth.verifyOtp({ email, token, type: kind === "recovery" ? "recovery" : "email" });
      if (error) throw authError(error);
    },
    async resendSignupCode(email) {
      const { error } = await sb.auth.resend({ type: "signup", email });
      if (error) throw authError(error);
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw authError(error);
    },
    async signOut() { await sb.auth.signOut(); },
    // Emails a 6-digit code (see supabase/email-templates/reset-password.html)
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) throw authError(error);
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw authError(error);
      // Sign out other devices. The password is already saved, so a failure here is not an error.
      try { await sb.auth.signOut({ scope: "others" }); } catch { /* ignore */ }
    },
    // Notifies the app about sign-in / sign-out / password-recovery events
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => cb(event));
      return () => data.subscription.unsubscribe();
    },
    async session() {
      const { data } = await sb.auth.getSession();
      const u = data.session && data.session.user;
      if (!u) return null;
      const [p, sig] = (await Promise.all([
        sb.from("profiles").select("*").eq("id", u.id).maybeSingle(),
        sb.from("signatures").select("image").eq("user_id", u.id).maybeSingle(),
      ])).map(chk);
      return p && { ...p, signature: sig?.image || "" };
    },
    // Signatures are private to their owner; the database copies one onto a page when it is signed
    async saveSignature(user_id, image) { chk(await sb.from("signatures").upsert({ user_id, image }, { onConflict: "user_id" })); },
    async list(table, match = {}, order, cols = "*") {
      let q = sb.from(table).select(cols);
      for (const [k, v] of Object.entries(match)) q = v === null ? q.is(k, null) : q.eq(k, v);
      if (order) q = q.order(order.col, { ascending: !order.desc });
      return chk(await q);
    },
    // A supervisor's students and unsigned pages, without photos or signature images, so the dashboard stays quick with many students
    async myStudents() {
      return this.list("students", {}, null, "id,matric_no,institution,company_name,start_date,end_date,industry_supervisor_id,school_supervisor_id");
    },
    async unsignedPages() {
      return chk(await sb.from("logbook_pages")
        .select("id,student_id,kind,period_start,period_end,status,sent_at,industry_signed_at,school_signed_at")
        .eq("status", "sent").or("industry_signed_at.is.null,school_signed_at.is.null").order("sent_at", { ascending: false }));
    },
    // to: "all" or a list of student ids. The server checks they are this supervisor's students
    async messageStudents(to, message) {
      const { data } = await sb.auth.getSession();
      const r = await fetch("/api/message", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify({ to, message }) })
        .catch(() => { throw new Error("No connection. Check your internet and try again."); });
      const out = await r.json().catch(() => null);
      if (!r.ok || !out) throw new Error(out?.error || "The message couldn't be sent. Please try again.");
      return out;
    },
    async get(table, id) { return chk(await sb.from(table).select("*").eq("id", id).maybeSingle()); },
    async insert(table, row) { return chk(await sb.from(table).insert(row).select().single()); },
    async update(table, id, patch) { return chk(await sb.from(table).update(patch).eq("id", id).select().single()); },
    async remove(table, id) { chk(await sb.from(table).delete().eq("id", id)); },
    async rpc(fn, args) { return chk(await sb.rpc(fn, args)); },
    // Live updates through Supabase Realtime (Row Level Security still applies)
    subscribe(table, cb) {
      const ch = sb.channel(`live-${table}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, (p) => cb({ eventType: p.eventType, new: p.new, old: p.old }))
        .subscribe();
      return () => { sb.removeChannel(ch); };
    },
  };
}

const DB = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY ? SupabaseDB() : null; // null: keys missing, see main.jsx
export default DB;
