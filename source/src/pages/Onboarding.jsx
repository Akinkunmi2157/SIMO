// =====================================================================
//  Account setup wizard — shown right after sign-up (and until finished).
//  Students: personal → academic → placement → organization → signature.
//  Industry / institution supervisors: a shorter, role-specific setup.
// =====================================================================
import { useLayoutEffect, useRef, useState } from "react";
import cfg from "../config";
import DB from "../lib/db";
import { smooth } from "../lib/smooth";
import { useApp } from "../context";
import { ROLE, fmt, readImage } from "../lib/logic";
import { navigate } from "../lib/router";
import Icon from "../components/Icon";
import InstitutionPicker from "../components/InstitutionPicker";
import Picker from "../components/Picker";
import { BUSINESSES, COURSES, DEPARTMENTS, FACULTIES, JOBS, RANKS } from "../lib/choices";
import { SignaturePad, FieldError } from "../components/ui";
import * as R from "../lib/rules";
import { focusFirstError } from "../lib/validate";

const STEPS = {
  student: [
    { key: "personal", title: "Personal details", icon: "user" },
    { key: "academic", title: "Academic details", icon: "school" },
    { key: "placement", title: "Placement", icon: "building" },
    { key: "organization", title: "Organization profile", icon: "file" },
    { key: "finish", title: "Signature & review", icon: "pen" },
  ],
  industry_supervisor: [
    { key: "personal", title: "Your details", icon: "user" },
    { key: "company", title: "Your organization", icon: "building" },
    { key: "finish", title: "Signature & review", icon: "pen" },
  ],
  school_supervisor: [
    { key: "personal", title: "Your details", icon: "user" },
    { key: "institution", title: "Your institution", icon: "school" },
    { key: "finish", title: "Signature & review", icon: "pen" },
  ],
};

// A labelled field. `err` shows a message under it and marks it invalid.
const Field = ({ label, children, wide, err, optional }) => (
  <div className={`ob-field ${wide ? "wide" : ""} ${err ? "has-err" : ""}`}>
    <label>{label}{optional && <span className="opt"> (optional)</span>}</label>
    <div className={err ? "invalid" : ""}>{children}</div>
    <FieldError msg={err} />
  </div>
);

// Which rules apply to each step
const stepErrors = (key, v, role) => ({
  personal: () => R.personal(v, role),
  academic: () => R.academic(v),
  placement: () => R.placement(v),
  organization: () => R.organization(v),
  company: () => R.supervisorOrg(v, role),
  institution: () => R.supervisorOrg(v, role),
}[key] || (() => ({})))();

export default function Onboarding() {
  const { me, myStudent, refresh, load, enter: open, safe, toast } = useApp();
  const steps = STEPS[me.role] || STEPS.student;
  const s = myStudent || {};
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  const ready = useRef(null); // the dashboard's data, loading while "You're all set" is on screen
  const list = useRef();
  // On phones the steps are a sideways strip: keep the current one in view
  useLayoutEffect(() => {
    const ol = list.current, li = ol?.children[step];
    if (li && ol.scrollWidth > ol.clientWidth) ol.scrollLeft = li.offsetLeft - ol.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2;
  }, [step]);
  const [v, setV] = useState({
    full_name: me.full_name || "", phone: me.phone || "", job_title: me.job_title || "", organisation: me.organisation || "",
    institution: me.role === "student" ? s.institution || "" : me.institution || "", signature: me.signature || "",
    photo: s.photo || "", faculty: s.faculty || "", department: s.department || "", course: s.course || "", level: s.level || "",
    matric_no: s.matric_no || "", siwes_phase: s.siwes_phase || "SIWES I", company_name: s.company_name || "", company_sector: s.company_sector || "",
    company_size: s.company_size || "", company_address: s.company_address || "", start_date: s.start_date || "", end_date: s.end_date || "",
    products: s.products || "", org_structure: s.org_structure || "", org_chart: s.org_chart || "",
  });
  const clearErr = (k) => errs[k] && setErrs((x) => { const n = { ...x }; delete n[k]; return n; });
  const put = (k) => (x) => { setV({ ...v, [k]: x }); clearErr(k); };
  const set = (k) => (e) => put(k)(e.target.value);
  const cur = steps[step];
  const isStudent = me.role === "student";
  const orgFilled = Boolean(v.products.trim() || v.org_structure.trim() || v.org_chart);
  // A step counts as "done" only if it was filled in; an empty optional step shows as "skipped"
  const stepState = (i) => {
    if (i === step && !done) return "now";
    if (i > step && !done) return "";
    return steps[i].key === "organization" && !orgFilled ? "skipped" : "done";
  };
  const firstName = (v.full_name || "").replace(/^(Dr|Engr|Prof|Mr|Mrs|Ms)\.?\s+/i, "").split(" ")[0];

  const next = async (e) => {
    e.preventDefault();
    const found = stepErrors(cur.key, v, me.role);
    setErrs(found);
    if (Object.keys(found).length) {
      toast(Object.keys(found).length === 1 ? "Please correct the highlighted field" : `Please correct the ${Object.keys(found).length} highlighted fields`, true);
      return focusFirstError(found);
    }
    if (step < steps.length - 1) { go(step + 1); return; }
    await finish();
  };

  const finish = async () => {
    for (let i = 0; i < steps.length; i++) {
      const found = stepErrors(steps[i].key, v, me.role);
      if (Object.keys(found).length) { go(i); setErrs(found); toast("Some details need correcting before you finish", true); return; }
    }
    setBusy(true);
    try {
      await safe(async () => {
        const profile = { full_name: v.full_name.trim(), phone: v.phone.trim() };
        if (!isStudent) Object.assign(profile, { job_title: v.job_title.trim(), organisation: v.organisation.trim(), ...(me.role === "school_supervisor" ? { institution: v.institution.trim() } : {}) });
        await DB.update("profiles", me.id, profile);
        if (v.signature) await DB.saveSignature(me.id, v.signature);
        if (isStudent) {
          const keys = ["photo", "institution", "faculty", "department", "course", "level", "matric_no", "siwes_phase", "company_name", "company_sector",
            "company_size", "company_address", "start_date", "end_date", "products", "org_structure", "org_chart"];
          await DB.update("students", me.id, Object.fromEntries(keys.map((k) => [k, typeof v[k] === "string" ? v[k].trim() : v[k]])));
        }
      });
      ready.current = load();
      ready.current.catch(() => {}); // tried again when the button is pressed
      smooth(() => { setDone(true); toCard(); }, "next");
    } catch { /* message already shown */ } finally { setBusy(false); }
  };
  const enter = async () => {
    setBusy(true);
    try {
      const data = await safe(() => ready.current.catch(() => load()));
      navigate("#/dashboard"); open(data);
    } catch { /* message already shown */ } finally { setBusy(false); }
  };
  const signOut = async () => { await DB.signOut(); navigate(""); refresh(); };
  const pick = async (k, e, w) => { const url = await safe(() => readImage(e.target.files[0], w)); setV({ ...v, [k]: url }); clearErr(k); };
  // Desktop: top of the page. Phones: top of the form, below the green header
  const toCard = () => {
    const card = document.querySelector(".ob-card"), phone = window.matchMedia("(max-width: 900px)").matches;
    window.scrollTo(0, phone && card ? Math.max(0, card.getBoundingClientRect().top + window.scrollY - 12) : 0);
  };
  const go = (i) => smooth(() => { setErrs({}); setStep(i); toCard(); }, i > step ? "next" : "back");
  const E = (k) => errs[k];

  return (
    <div className="ob">
      <aside className="ob-side">
        <div className="ob-brand"><div className="logo-mark">S</div><div><b>{cfg.APP_NAME}</b><span>Account setup</span></div></div>
        <h2>Welcome{firstName ? `, ${firstName}` : ""}.</h2>
        <p className="ob-lead">{isStudent
          ? "Let's set up your SIWES profile. This fills your logbook's Student's Particulars and Organization pages, so your supervisors can start working with you."
          : `Set up your ${ROLE[me.role].toLowerCase()} profile. Your name, position and signature appear on the logbooks you sign.`}</p>
        <ol className="ob-steps" ref={list}>
          {steps.map((st, i) => {
            const state = stepState(i);
            return (
              <li key={st.key} className={state}>
                <span className="ob-dot">{state === "done" ? <Icon name="check" size={14} strokeWidth={2.6} /> : state === "skipped" ? "–" : i + 1}</span>
                <span><b>{st.title}</b>{state === "skipped" && <small>Skipped</small>}</span>
              </li>);
          })}
        </ol>
        <div className="ob-side-foot">Signed in as {me.email} · <a href="#" onClick={(e) => { e.preventDefault(); signOut(); }}>Sign out</a></div>
      </aside>

      <main className="ob-main">
        {done ? (
          <div className="ob-card ob-done">
            <div className="ob-done-icon"><Icon name="check" size={34} strokeWidth={2.4} /></div>
            <h1>You're all set{firstName ? `, ${firstName}` : ""}!</h1>
            <p className="muted">{isStudent
              ? "Your profile is complete. Next, send your two supervisors their links, then fill in your first day."
              : "Your profile is complete. Pages your student sends you will appear on your dashboard, ready to sign."}</p>
            {isStudent && (!orgFilled || !v.photo || !v.signature) && (
              <div className="ob-todo">
                <b>Still to add for your logbook</b>
                <ul>{!orgFilled && <li>Organization profile (products, structure and chart)</li>}{!v.photo && <li>Passport photograph</li>}{!v.signature && <li>Signature</li>}</ul>
                <span className="muted small">You'll find them under My details.</span>
              </div>)}
            <button className="btn primary lg" id="obEnter" disabled={busy} onClick={enter}>Go to my dashboard <Icon name="arrow" size={16} /></button>
          </div>
        ) : (
          <form className="ob-card" id="obForm" onSubmit={next} noValidate>
            <div className="ob-head">
              <span className="ob-count">Step {step + 1} of {steps.length}</span>
              <h1><Icon name={cur.icon} size={22} /> {cur.title}</h1>
              <div className="ob-progress"><i style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
            </div>

            {cur.key === "personal" && (
              <div className="ob-grid">
                {isStudent && (
                  <div className="ob-photo wide">
                    <div className="photo-box">{v.photo ? <img src={v.photo} alt="Passport" /> : <><Icon name="user" size={26} /><br />Passport photo</>}</div>
                    <div><b>Passport photograph</b><span className="opt"> (optional)</span><br />
                      <label className="btn sm" style={{ margin: ".5rem 0 0", fontWeight: 500 }}>Upload photo<input type="file" accept="image/*" hidden onChange={(e) => pick("photo", e, 360)} /></label></div>
                  </div>)}
                <Field err={E("full_name")} label="Full name"><input name="full_name" required value={v.full_name} onChange={set("full_name")} /></Field>
                <Field err={E("phone")} label="Phone number"><input name="phone" type="tel" required value={v.phone} onChange={set("phone")} /></Field>
                {me.role === "industry_supervisor" && <Field err={E("job_title")} label="Position / job title" wide><Picker rows={JOBS} name="job_title" label="Position / job title" value={v.job_title} onChange={put("job_title")} /></Field>}
                {me.role === "school_supervisor" && <Field err={E("job_title")} label="Rank / title" wide><Picker rows={RANKS} name="job_title" label="Rank / title" value={v.job_title} onChange={put("job_title")} /></Field>}
              </div>)}

            {cur.key === "academic" && (
              <div className="ob-grid">
                <Field err={E("institution")} label="Institution" wide>
                  <InstitutionPicker value={v.institution} required onChange={put("institution")} /></Field>
                <Field err={E("faculty")} label="Faculty / school" optional><Picker rows={FACULTIES} name="faculty" label="Faculty / school" value={v.faculty} onChange={put("faculty")} /></Field>
                <Field err={E("department")} label="Department"><Picker rows={COURSES} name="department" label="Department" value={v.department} onChange={put("department")} /></Field>
                <Field err={E("course")} label="Course of study" optional><Picker rows={COURSES} name="course" label="Course of study" value={v.course} onChange={put("course")} /></Field>
                <Field label="Level"><select name="level" value={v.level} onChange={set("level")}>
                  <option value="">— select —</option>{["100", "200", "300", "400", "500", "ND I", "ND II", "HND I", "HND II"].map((l) => <option key={l}>{l}</option>)}</select></Field>
                <Field err={E("matric_no")} label="Matric / registration number"><input name="matric_no" required value={v.matric_no} onChange={set("matric_no")} /></Field>
                <Field label="SIWES phase"><select name="siwes_phase" value={v.siwes_phase} onChange={set("siwes_phase")}><option>SIWES I</option><option>SIWES II</option></select></Field>
              </div>)}

            {cur.key === "placement" && (
              <div className="ob-grid">
                <Field err={E("company_name")} label="Organization / establishment" wide><input name="company_name" required value={v.company_name} onChange={set("company_name")} /></Field>
                <Field err={E("company_sector")} label="Type of business" optional><Picker rows={BUSINESSES} name="company_sector" label="Type of business" value={v.company_sector} onChange={put("company_sector")} /></Field>
                <Field label="Size of organization"><select name="company_size" value={v.company_size} onChange={set("company_size")}>
                  <option value="">— select —</option><option>Large</option><option>Medium</option><option>Small</option></select></Field>
                <Field err={E("start_date")} label="Training start date"><input type="date" name="start_date" required value={v.start_date} onChange={set("start_date")} /></Field>
                <Field err={E("end_date")} label="Training end date"><input type="date" name="end_date" required value={v.end_date} onChange={set("end_date")} /></Field>
                <Field err={E("company_address")} label="Full address of organization" optional wide><textarea name="company_address" style={{ minHeight: 70 }} value={v.company_address} onChange={set("company_address")} /></Field>
              </div>)}

            {cur.key === "organization" && (
              <div className="ob-grid">
                <Field err={E("products")} label="Products / jobs undertaken, one per line" optional wide><textarea name="products" value={v.products} onChange={set("products")} /></Field>
                <Field err={E("org_structure")} label="Description of organization structure" optional wide><textarea name="org_structure" style={{ minHeight: 100 }} value={v.org_structure} onChange={set("org_structure")} /></Field>
                <Field label="Organization chart" optional wide>
                  <div className="row"><label className="btn sm" style={{ margin: 0, fontWeight: 500 }}>Upload chart<input type="file" accept="image/*" hidden onChange={(e) => pick("org_chart", e, 1400)} /></label>
                    {v.org_chart && <button type="button" className="btn sm" onClick={() => setV({ ...v, org_chart: "" })}>Remove</button>}</div>
                  {v.org_chart && <img src={v.org_chart} alt="Organization chart" className="ob-chart" />}
                </Field>
              </div>)}

            {cur.key === "company" && (
              <div className="ob-grid">
                <Field err={E("organisation")} label="Company / organization name" wide><input name="organisation" required value={v.organisation} onChange={set("organisation")} /></Field>
              </div>)}

            {cur.key === "institution" && (
              <div className="ob-grid">
                <Field err={E("institution")} label="Institution" wide>
                  <InstitutionPicker value={v.institution} required onChange={put("institution")} /></Field>
                <Field err={E("organisation")} label="Faculty / department" wide><Picker rows={DEPARTMENTS} name="organisation" label="Faculty / department" value={v.organisation} onChange={put("organisation")} /></Field>
              </div>)}

            {cur.key === "finish" && (
              <div className="ob-grid">
                <div className="wide">
                  <label>Signature<span className="opt"> (optional)</span></label>
                  <SignaturePad current={v.signature} onSave={(url) => { setV({ ...v, signature: url }); toast("Signature added"); }} />
                </div>
                <div className="ob-review wide">
                  <h3>Review</h3>
                  <dl>
                    <dt>Name</dt><dd>{v.full_name}</dd><dt>Phone</dt><dd>{v.phone}</dd>
                    {!isStudent && <><dt>{me.role === "industry_supervisor" ? "Position" : "Rank"}</dt><dd>{v.job_title}</dd></>}
                    {me.role === "industry_supervisor" && <><dt>Organization</dt><dd>{v.organisation}</dd></>}
                    {me.role === "school_supervisor" && <><dt>Institution</dt><dd>{v.institution}</dd><dt>Department</dt><dd>{v.organisation}</dd></>}
                    {isStudent && <>
                      <dt>Institution</dt><dd>{v.institution}</dd><dt>Department</dt><dd>{[v.department, v.course, v.level && `${v.level} level`].filter(Boolean).join(" · ")}</dd>
                      <dt>Matric no.</dt><dd>{v.matric_no}</dd><dt>Placement</dt><dd>{v.company_name}</dd>
                      <dt>Training period</dt><dd>{fmt(v.start_date)} – {fmt(v.end_date)} ({v.siwes_phase})</dd>
                      <dt>Organization profile</dt><dd>{orgFilled ? "Added" : <span className="muted">Not added</span>}</dd>
                      <dt>Passport photo</dt><dd>{v.photo ? "Added" : <span className="muted">Not added</span>}</dd>
                    </>}
                    <dt>Signature</dt><dd>{v.signature ? "Added" : <span className="muted">Not added</span>}</dd>
                  </dl>
                </div>
              </div>)}

            <div className="ob-actions">
              {step > 0 && <button type="button" className="btn" onClick={() => go(step - 1)}><Icon name="back" size={16} /> Back</button>}
              <span className="spacer" />
              {cur.key === "organization" && orgFilled && <button key="skip-ghost" type="button" className="btn ghost" id="obSkip" onClick={() => { setV({ ...v, products: "", org_structure: "", org_chart: "" }); go(step + 1); }}>Clear &amp; skip</button>}
              {cur.key === "organization" && !orgFilled
                ? <button key="skip" type="button" className="btn lg" id="obSkip" onClick={() => go(step + 1)}>Skip for now <Icon name="arrow" size={16} /></button>
                : <button key={`next-${step}`} className="btn primary lg" id="obNext" disabled={busy}>
                    {step < steps.length - 1 ? <>Continue <Icon name="arrow" size={16} /></> : busy ? "Saving…" : <>Finish setup <Icon name="check" size={16} /></>}
                  </button>}
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
