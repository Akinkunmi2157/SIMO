// Sign in / create account / forgot password. New accounts and password resets are confirmed with a 6-digit email code.
import { useEffect, useRef, useState } from "react";
import cfg from "../config";
import DB from "../lib/db";
import { useApp } from "../context";
import { navigate } from "../lib/router";
import Icon from "../components/Icon";
import { FieldError, PasswordInput, errProps } from "../components/ui";
import * as R from "../lib/rules";

const emailErr = (e) => {
  const v = String(e || "").trim();
  if (!v) return "Email is required.";
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return "Enter a valid email address, e.g. name@gmail.com.";
  if (/@(test|example|mail)\.(com|ng)$/i.test(v) || /^(test|asdf|abc|xxx|qwerty)\d*@/i.test(v)) return "Use your real email address — you'll need it to reset your password.";
  return "";
};

const CODE_LENGTH = 6;   // must match "Email OTP length" in Supabase
const RESEND_AFTER = 60; // seconds

export default function Auth() {
  const { refresh, safe, toast } = useApp();
  // Opened from a supervisor invitation link?
  const [code] = useState(() => { try { return localStorage.getItem("simo_invite") || (window.location.hash.match(/^#\/join\/([\w-]+)/) || [])[1] || null; } catch { return null; } });
  const [invite, setInvite] = useState(null);
  const [mode, setMode] = useState(code ? "up" : "in");
  const [leaving, setLeaving] = useState(false);
  const [f, setF] = useState({ full_name: "", role: "student", email: "", password: "" });
  const [errs, setErrs] = useState({});
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const working = useRef(false);
  const invited = invite && !invite.bad;
  const isCode = mode === "upCode" || mode === "resetCode";
  const email = f.email.trim().toLowerCase();
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const show = (m) => { setMode(m); setErrs({}); setOtp(""); };
  const askCode = (m) => { show(m); setWait(RESEND_AFTER); };
  useEffect(() => {
    if (!code) return;
    DB.rpc("invitation_preview", { code }).then((p) => {
      if (!p || p.status !== "pending") { setInvite({ bad: true, accepted: p?.status === "accepted" }); return; }
      setInvite(p); setF((x) => ({ ...x, role: p.role }));
    }).catch(() => setInvite({ bad: true }));
  }, [code]);
  const forget = () => { try { localStorage.removeItem("simo_invite"); } catch { /* unavailable */ } setInvite(null); navigate(""); window.location.reload(); };
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: "" }); };

  // After a successful sign-in: the green panel slides right, the white panel slides left, then the dashboard opens
  const enter = async () => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setLeaving(true);
    await new Promise((r) => setTimeout(r, reduce ? 0 : 950));
    navigate("#/dashboard"); refresh();
  };
  // One request at a time; safe() has already shown any error
  const once = async (work) => {
    if (leaving || working.current) return;
    working.current = true; setBusy(true);
    try { await work(); } catch (e) { if (!e.shown) throw e; } finally { working.current = false; setBusy(false); }
  };
  const submit = (e) => {
    e.preventDefault();
    return once(async () => {
      if (mode === "reset") {
        await safe(() => DB.resetPassword(email));
        askCode("resetCode"); return;
      }
      if (mode === "resetCode") { // success opens SetNewPassword (PASSWORD_RECOVERY in context.jsx)
        await safe(() => DB.verifyCode(email, otp, "recovery")); return;
      }
      if (mode === "upCode") {
        await safe(() => DB.verifyCode(email, otp, "signup"));
        // If this email was signed up before but never confirmed, Supabase kept that first password.
        // The email is proven now, so save the password typed here.
        if (f.password) await DB.updatePassword(f.password).catch((err) => { if (err.code !== "same_password") toast("Email confirmed. If you can't sign in later, use Forgot password.", true); });
        await enter(); return;
      }
      if (mode === "up") {
        const found = R.V.check({ full_name: () => R.V.personName(f.full_name), email: () => emailErr(f.email), password: () => R.V.password(f.password) });
        setErrs(found);
        if (Object.keys(found).length) return;
        const r = await safe(() => DB.signUp({ ...f, email }));
        if (r.exists) { toast("This email already has an account. Sign in or reset your password.", true); show("in"); return; }
        if (r.needsConfirm) { askCode("upCode"); return; }
      } else {
        try { await DB.signIn(email, f.password); }
        catch (err) {
          if (err.code !== "email_not_confirmed") await safe(() => Promise.reject(err));
          await safe(() => DB.resendSignupCode(email), "Your email isn't confirmed yet. We've sent you a code.");
          askCode("upCode"); return;
        }
      }
      await enter();
    });
  };
  const resend = () => once(async () => {
    await safe(() => (mode === "upCode" ? DB.resendSignupCode(email) : DB.resetPassword(email)), "New code sent. Use the newest email.");
    setOtp(""); setWait(RESEND_AFTER);
  });

  return (
    <div className={`auth ${leaving ? "leaving" : ""}`}>
      <section className="auth-hero">
        <div style={{ maxWidth: 480 }}>
          <div className="logo-mark" style={{ width: 52, height: 52, fontSize: "1.4rem", marginBottom: "1rem" }}>S</div>
          <div className="brand">{cfg.APP_NAME}</div>
          <h1>{cfg.APP_TAGLINE}</h1>
          <p>{cfg.PROGRAMME_NAME}</p>
          <ul>
            <li>Write your logbook, day by day</li>
            <li>Give your supervisors access when it is ready</li>
            <li>Both supervisors sign it online</li>
            <li>Print the finished logbook</li>
          </ul>
        </div>
      </section>
      <section className="auth-form"><div className="auth-card card">
        {invited && (
          <div className="invite-banner" id="inviteBanner">
            <Icon name="link" size={18} />
            <div><b>{invite.student_name}</b> invited you to be their <b>{invite.role === "industry_supervisor" ? "industry-based" : "school"} supervisor</b>
              {[invite.institution, invite.company_name].filter(Boolean).length > 0 && <small>{[invite.institution, invite.company_name].filter(Boolean).join(" · ")}</small>}
              <small>Create your account below — or sign in if you already have one. You'll be linked to {invite.student_name.split(" ")[0]} automatically.</small></div>
          </div>)}
        {invite?.bad && (
          <div className="invite-banner bad">
            <Icon name="link" size={18} />
            <div><b>{invite.accepted ? "This invitation has already been used." : "This invitation link isn't valid any more."}</b>
              <small>Ask the student to send you a new link. <a href="#" onClick={(e) => { e.preventDefault(); forget(); }}>Continue without it</a></small></div>
          </div>)}
        {!isCode && <div className="tabs">
          <a href="#" className={mode === "in" ? "active" : ""} data-m="in" onClick={(e) => { e.preventDefault(); show("in"); }}>Sign in</a>
          <a href="#" className={mode === "up" ? "active" : ""} data-m="up" onClick={(e) => { e.preventDefault(); show("up"); }}>Create account</a>
        </div>}
        <form id="authf" onSubmit={submit} noValidate={mode === "up"}>
          {mode === "up" && <>
            <label htmlFor="auth-name">Full name</label><input id="auth-name" autoComplete="name" name="full_name" required placeholder="e.g. Adaeze Nwosu" value={f.full_name} onChange={set("full_name")} {...errProps(errs, "full_name")} /><FieldError msg={errs.full_name} />
            {!invited && <p className="small muted">This is a student account. Supervisors: open the link your student sent you.</p>}
          </>}
          {mode === "reset" && <p className="small muted" style={{ marginTop: 0 }}>Enter your account email. We'll send you a {CODE_LENGTH}-digit code to set a new password.</p>}
          {!isCode && <><label htmlFor="auth-email">Email</label><input id="auth-email" name="email" type="email" required autoComplete="email" value={f.email} onChange={set("email")} {...errProps(errs, "email")} /><FieldError msg={errs.email} /></>}
          {(mode === "in" || mode === "up") && <>
            <label htmlFor="auth-password">Password</label><PasswordInput id="auth-password" name="password" required minLength={6} autoComplete={mode === "up" ? "new-password" : "current-password"} value={f.password} onChange={set("password")} {...errProps(errs, "password")} />
            {errs.password ? <FieldError msg={errs.password} /> : mode === "up" && <div className="small muted">At least 8 characters, with letters and a number.</div>}
          </>}
          {mode === "in" && <div className="right" style={{ marginTop: ".4rem" }}><a href="#" className="small" id="forgot" onClick={(e) => { e.preventDefault(); show("reset"); }}>Forgot password?</a></div>}
          {isCode && <>
            <h2 className="auth-title">{mode === "upCode" ? "Confirm your email" : "Reset your password"}</h2>
            <p className="small muted">{mode === "upCode" ? <>We sent a {CODE_LENGTH}-digit code to <b>{email}</b>.</> : <>If <b>{email}</b> has an account, we sent it a {CODE_LENGTH}-digit code.</>} Check your spam folder too.</p>
            <label htmlFor="auth-code">{CODE_LENGTH}-digit code</label>
            <input id="auth-code" key={mode} className="otp" inputMode="numeric" autoComplete="one-time-code" autoFocus required value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))} />
          </>}
          <div style={{ marginTop: "1rem" }}><button className="btn primary block" type="submit" disabled={busy || (isCode && otp.length !== CODE_LENGTH)}>{busy ? "Please wait…" : { in: "Sign in", up: "Create account", reset: "Send code", upCode: "Confirm email", resetCode: "Continue" }[mode]}</button></div>
          {isCode && <div className="auth-links small">
            <button type="button" className="linkish" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? `Resend code in ${wait}s` : "Resend code"}</button>
            <button type="button" className="linkish" disabled={busy} onClick={() => show(mode === "upCode" ? "up" : "reset")}>Change email</button>
          </div>}
          {mode === "reset" && <p className="small" style={{ textAlign: "center" }}><a href="#" onClick={(e) => { e.preventDefault(); show("in"); }}>← Back to sign in</a></p>}
        </form>
      </div></section>
    </div>
  );
}

// Shown after the user enters a correct password-reset code
export function SetNewPassword() {
  const { safe, setRecovery, refresh } = useApp();
  const [pw, setPw] = useState({ a: "", b: "" });
  const submit = async (e) => {
    e.preventDefault();
    const weak = R.V.password(pw.a);
    if (weak) return safe(() => Promise.reject(new Error(weak))).catch(() => {});
    if (pw.a !== pw.b) return safe(() => Promise.reject(new Error("The two passwords do not match"))).catch(() => {});
    await safe(() => DB.updatePassword(pw.a), "Password updated. You are signed in.");
    setRecovery(false); navigate("#/dashboard"); refresh();
  };
  return (
    <div className="auth">
      <section className="auth-hero"><div style={{ maxWidth: 480 }}>
        <div className="brand">{cfg.APP_NAME}</div><h1>Set a new password</h1>
        <p>Choose a new password for your account. You will stay signed in afterwards.</p>
      </div></section>
      <section className="auth-form"><div className="auth-card card">
        <form id="pwf" onSubmit={submit}>
          <label htmlFor="new-pw">New password</label><PasswordInput id="new-pw" name="newpw" required minLength={6} autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
          <label htmlFor="new-pw2">Confirm new password</label><PasswordInput id="new-pw2" name="newpw2" required minLength={6} autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
          <div style={{ marginTop: "1rem" }}><button className="btn primary block">Save new password</button></div>
        </form>
      </div></section>
    </div>
  );
}
