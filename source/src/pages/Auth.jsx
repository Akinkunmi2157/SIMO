// Sign in / create account
import { useEffect, useState } from "react";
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

const DEMOS = [
  ["student@demo.ng", "Student (MIVA)", "Daniel Akinbola"],
  ["grace@demo.ng", "Student (UNILAG)", "Grace Eze"],
  ["industry@demo.ng", "Industry Supervisor", "Engr. Chinedu Okafor"],
  ["school@demo.ng", "Institution Supervisor", "Dr. Amina Bello"],
  ["unilag.lecturer@demo.ng", "UNILAG Supervisor", "Prof. Ngozi Okeke"],
  ["admin@demo.ng", "Coordinator (Admin)", "Dr. Funmilayo Adeyemi"],
];

export default function Auth() {
  const { refresh, safe, toast } = useApp();
  // Opened from a supervisor invitation link?
  const [code] = useState(() => { try { return localStorage.getItem("simo_invite") || (window.location.hash.match(/^#\/join\/([\w-]+)/) || [])[1] || null; } catch { return null; } });
  const [invite, setInvite] = useState(null);
  const [mode, setMode] = useState(code ? "up" : "in");
  const [leaving, setLeaving] = useState(false);
  const [f, setF] = useState({ full_name: "", role: "student", email: "", password: "" });
  const demo = DB.mode === "demo";
  const [errs, setErrs] = useState({});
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
  const submit = async (e) => {
    e.preventDefault();
    if (leaving) return;
    if (mode === "reset") {
      await safe(() => DB.resetPassword(f.email.trim()), "Check your email for a link to set a new password.");
      setMode("in"); return;
    }
    if (mode === "up") {
      const found = R.V.check({ full_name: () => R.V.personName(f.full_name), email: () => emailErr(f.email), password: () => R.V.password(f.password) });
      setErrs(found);
      if (Object.keys(found).length) return;
      const r = await safe(() => DB.signUp(f));
      if (r.needsConfirm) { toast("Account created. Check your email to confirm, then sign in."); setMode("in"); return; }
    } else await safe(() => DB.signIn(f.email, f.password));
    enter();
  };
  const demoLogin = async (email) => { if (leaving) return; await safe(() => DB.signIn(email, "demo1234")); enter(); };

  return (
    <div className={`auth ${leaving ? "leaving" : ""}`}>
      <section className="auth-hero">
        <div style={{ maxWidth: 480 }}>
          <div className="logo-mark" style={{ width: 52, height: 52, fontSize: "1.4rem", marginBottom: "1rem" }}>S</div>
          <div className="brand">{cfg.APP_NAME}</div>
          <h1>{cfg.APP_TAGLINE}</h1>
          <p>{cfg.INSTITUTION_NAME ? `${cfg.INSTITUTION_NAME} — ` : ""}{cfg.PROGRAMME_NAME}</p>
          <ul>
            <li>Record daily training activities, skills and hours</li>
            <li>Submit weekly and monthly reports</li>
            <li>Supervisors review, comment, approve and evaluate</li>
            <li>Track progress and download the final training logbook</li>
          </ul>
          {demo && <span className="badge-demo">Demo mode — data is stored only in this browser</span>}
        </div>
      </section>
      <section className="auth-form"><div className="auth-card card">
        {invite && !invite.bad && (
          <div className="invite-banner" id="inviteBanner">
            <Icon name="link" size={18} />
            <div><b>{invite.student_name}</b> invited you to be their <b>{invite.role === "industry_supervisor" ? "industry-based" : "institution-based"} supervisor</b>
              {[invite.institution, invite.company_name].filter(Boolean).length > 0 && <small>{[invite.institution, invite.company_name].filter(Boolean).join(" · ")}</small>}
              <small>Create your account below — or sign in if you already have one. You'll be linked to {invite.student_name.split(" ")[0]} automatically.</small></div>
          </div>)}
        {invite?.bad && (
          <div className="invite-banner bad">
            <Icon name="link" size={18} />
            <div><b>{invite.accepted ? "This invitation has already been used." : "This invitation link isn't valid any more."}</b>
              <small>Ask the student to send you a new link. <a href="#" onClick={(e) => { e.preventDefault(); forget(); }}>Continue without it</a></small></div>
          </div>)}
        <div className="tabs">
          <a href="#" className={mode === "in" ? "active" : ""} data-m="in" onClick={(e) => { e.preventDefault(); setMode("in"); setErrs({}); }}>Sign in</a>
          <a href="#" className={mode === "up" ? "active" : ""} data-m="up" onClick={(e) => { e.preventDefault(); setMode("up"); setErrs({}); }}>Create account</a>
        </div>
        <form id="authf" onSubmit={submit} noValidate={mode === "up"}>
          {mode === "up" && <>
            <label>Full name</label><input name="full_name" required placeholder="e.g. Adaeze Nwosu" value={f.full_name} onChange={set("full_name")} {...errProps(errs, "full_name")} /><FieldError msg={errs.full_name} />
            <label>I am a…</label>
            <select name="role" value={f.role} onChange={set("role")} disabled={!!(invite && !invite.bad)}>
              <option value="student">Student</option><option value="industry_supervisor">Industry-based supervisor</option><option value="school_supervisor">Institution-based supervisor</option>
            </select>
          </>}
          {mode === "reset" && <p className="small muted" style={{ marginTop: 0 }}>Enter your account email. We'll send you a link to set a new password.</p>}
          <label>Email</label><input name="email" type="email" required autoComplete="email" value={f.email} onChange={set("email")} {...errProps(errs, "email")} /><FieldError msg={errs.email} />
          {mode !== "reset" && <>
            <label>Password</label><PasswordInput name="password" required minLength={6} autoComplete={mode === "up" ? "new-password" : "current-password"} value={f.password} onChange={set("password")} {...errProps(errs, "password")} />
            {errs.password ? <FieldError msg={errs.password} /> : mode === "up" && <div className="small muted">At least 8 characters, with letters and a number.</div>}
          </>}
          {mode === "in" && <div className="right" style={{ marginTop: ".4rem" }}><a href="#" className="small" id="forgot" onClick={(e) => { e.preventDefault(); setMode("reset"); }}>Forgot password?</a></div>}
          <div style={{ marginTop: "1rem" }}><button className="btn primary block" type="submit">{mode === "up" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}</button></div>
          {mode === "reset" && <p className="small" style={{ textAlign: "center" }}><a href="#" onClick={(e) => { e.preventDefault(); setMode("in"); }}>← Back to sign in</a></p>}
        </form>
        {demo && mode === "in" && <>
          <p className="small muted" style={{ margin: "1.1rem 0 0" }}>Try a demo account (password <b>demo1234</b>):</p>
          <div className="demo-users">
            {DEMOS.map(([email, role, n]) => <button key={email} className="btn" data-demo={email} onClick={() => demoLogin(email)}><span><b>{role}</b><br />{n}</span></button>)}
          </div>
        </>}
      </div></section>
    </div>
  );
}

// Shown after the user clicks the password-reset link in their email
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
          <label>New password</label><PasswordInput name="newpw" required minLength={6} autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
          <label>Confirm new password</label><PasswordInput name="newpw2" required minLength={6} autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
          <div style={{ marginTop: "1rem" }}><button className="btn primary block">Save new password</button></div>
        </form>
      </div></section>
    </div>
  );
}
