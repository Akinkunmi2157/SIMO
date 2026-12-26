// Student pages: dashboard, daily logbook, weekly/monthly reports, messages, placement
import { useState } from "react";
import DB from "../lib/db";
import { useApp, useBundle } from "../context";
import {
  D, iso, today, addDays, initials, fmt, fmtDay, stats, score, weekRange, monthRange, monthName, monthsBetween, weekOf, groupByWeek, periodLabel, exportLogCSV, readImage,
} from "../lib/logic";
import { Empty, Loading, LogEntry, Modal, PageHeader, ProgressCards, ReportItem, ScoreTable, SignaturePad, Text, Thread, FieldError, errProps } from "../components/ui";
import * as R from "../lib/rules";
import InviteSupervisors from "../components/Invites";
import { focusFirstError } from "../lib/validate";
import Icon from "../components/Icon";
import InstitutionPicker from "../components/InstitutionPicker";

const NeedPlacement = () => (
  <div className="card">Set your training start and end dates first. <a href="#/placement" className="btn primary sm">Placement details</a></div>
);

// ------------------------------------------------------------ dashboard
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

function Person({ p, role, fallback }) {
  return (
    <div className="person">
      <span className="avatar sm">{p ? initials(p.full_name) : "?"}</span>
      <div><b>{p ? p.full_name : fallback}</b><small>{p ? [p.job_title, role === "industry" ? p.organisation : p.institution || p.organisation].filter(Boolean).join(" · ") : <a href="#/placement" data-invite-link>Invite them to SIMO →</a>}</small></div>
      <span className={`pill ${p ? "approved" : "pending"}`}>{role === "industry" ? "Industry" : "Institution"}</span>
    </div>
  );
}

export function StudentDashboard() {
  const { me, prof } = useApp();
  const [b] = useBundle(me.id);
  if (!b) return <Loading />;
  const s = b.student, st = stats(b), sc = score(b, st);
  const firstName = (me.full_name || "").split(" ")[0];
  const feedback = [
    ...b.logs.filter((l) => l.supervisor_comment).map((l) => ({ when: l.reviewed_at, who: l.reviewed_by, what: `Log entry · ${fmtDay(l.entry_date)}`, text: l.supervisor_comment, status: l.status })),
    ...b.reports.filter((r) => r.reviewer_comment).map((r) => ({ when: r.reviewed_at, who: r.reviewed_by, what: `${periodLabel(r)} report`, text: r.reviewer_comment, status: r.status })),
  ].sort((a, z) => (a.when < z.when ? 1 : -1)).slice(0, 4);
  // This week's Monday–Saturday strip
  const t = today(), monday = addDays(t, -((t.getDay() + 6) % 7));
  const week = [0, 1, 2, 3, 4, 5].map((i) => {
    const d = addDays(monday, i), k = iso(d), l = b.logs.find((x) => x.entry_date === k);
    const inPeriod = k >= s.start_date && k <= s.end_date, future = d > t;
    const state = l ? (l.absent ? "absent" : l.status) : !inPeriod ? "off" : future ? "future" : i === 5 ? "off" : "missing";
    return { d, k, state, isToday: k === iso(t) };
  });
  const LABEL = { approved: "Approved", pending: "Awaiting review", rejected: "Needs changes", absent: "Absent", missing: "Not logged", future: "Upcoming", off: "—" };
  const todayLogged = b.logs.some((l) => l.entry_date === iso(t));
  const nextWeek = [...Array(st.weekNow).keys()].map((i) => i + 1).find((n) => !st.weekly.some((r) => r.period_no === n));
  const daysLeft = Math.max(0, Math.round((D(s.end_date) - t) / 864e5));
  const graded = b.logs.length > 0 || b.evals.length > 0;

  return (
    <>
      <PageHeader eyebrow={greeting()} title={`Welcome back, ${firstName}`}
        subtitle={`${s.company_name} · Week ${st.weekNow} of ${st.totalWeeks} · ${daysLeft ? `${daysLeft} days to go` : "Training period ended"}`}
        actions={<><a className="btn" href="#/report"><Icon name="print" size={16} /> Training report</a>
          <a className="btn primary" href="#/logbook"><Icon name="plus" size={16} /> {todayLogged ? "Open logbook" : "Log today's work"}</a></>} />
      <ProgressCards st={st} />
      <div className="dash-grid">
        <div className="dash-main">
          <div className="card">
            <div className="card-h"><h3>This week</h3><span className="muted small">{fmt(iso(monday), { day: "numeric", month: "short" })} – {fmt(iso(addDays(monday, 5)), { day: "numeric", month: "short" })}</span><span className="spacer" />
              {nextWeek ? <a className="btn sm" href="#/reports">Week {nextWeek} report due</a> : <span className="pill approved">Reports up to date</span>}</div>
            <div className="weekstrip">
              {week.map((w) => (
                <a key={w.k} href="#/logbook" className={`daycell ${w.state} ${w.isToday ? "today" : ""}`}>
                  <span className="dow">{w.d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                  <span className="dnum">{w.d.getDate()}</span>
                  <span className="dstate">{LABEL[w.state]}</span>
                </a>))}
            </div>
          </div>
          <div className="card">
            <div className="card-h"><h3>Recent feedback</h3><span className="spacer" /><a className="small" href="#/logbook">View logbook →</a></div>
            {feedback.length ? <div className="feed">{feedback.map((f, i) => (
              <div key={i} className="feed-item">
                <span className={`feed-dot ${f.status}`} />
                <div><div className="feed-meta"><b>{f.what}</b><span className="muted"> · {prof(f.who)?.full_name || "Supervisor"}</span></div><Text className="pre feed-text">{f.text}</Text></div>
              </div>))}</div>
              : <Empty icon="chat" title="No feedback yet">Comments from your supervisors on your log entries and reports will appear here.</Empty>}
          </div>
        </div>
        <div className="dash-side">
          <div className="card">
            <div className="card-h"><h3>Assessment</h3><span className="spacer" />{graded ? <span className={`grade-badge g-${sc.grade}`}>{sc.grade}</span> : <span className="pill pending">Not graded yet</span>}</div>
            {graded ? <ScoreTable sc={sc} /> : <Empty icon="award" title="Your score builds up as you go">Attendance and logbook marks grow as you log your days. Supervisor evaluations and the end-of-training report complete your grade.</Empty>}
          </div>
          <div className="card">
            <div className="card-h"><h3>Supervisors</h3></div>
            <Person p={prof(s.industry_supervisor_id)} role="industry" fallback="Industry supervisor not assigned" />
            <Person p={prof(s.school_supervisor_id)} role="school" fallback="Institution supervisor not assigned" />
          </div>
        </div>
      </div>
    </>
  );
}

// live word counter shown under long text boxes
const wc = (t) => { const n = String(t || "").trim().split(/\s+/).filter(Boolean).length; return n ? `· ${n} word${n === 1 ? "" : "s"}` : ""; };

// ------------------------------------------------------------ daily logbook
const EMPTY_LOG = { id: "", entry_date: "", hours: 8, absent: false, activities: "", skills: "", tools: "" };

export function Logbook() {
  const { me, safe, toast } = useApp();
  const [b, reload] = useBundle(me.id);
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  if (!b) return <Loading />;
  const s = b.student, st = stats(b);
  if (!st.configured) return <NeedPlacement />;
  const maxDate = iso(today() < D(s.end_date) ? today() : D(s.end_date));
  const form = f || { ...EMPTY_LOG, entry_date: b.logs.some((l) => l.entry_date === maxDate) ? "" : maxDate };
  const set = (k) => (e) => { setF({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value, ...(k === "absent" ? { hours: e.target.checked ? 0 : 8 } : {}) }); setErrs({}); };

  const submit = async (e) => {
    e.preventDefault();
    const v = form;
    const found = { ...(v.entry_date ? {} : { entry_date: "Choose the date of this entry." }), ...R.logEntry(v) };
    setErrs(found);
    if (Object.keys(found).length) return focusFirstError(found);
    if (D(v.entry_date) < D(s.start_date) || D(v.entry_date) > D(s.end_date)) return toast("Date must be within your training period", true);
    if (D(v.entry_date) > today()) return toast("You cannot log a future date", true);
    const row = { entry_date: v.entry_date, week_no: weekOf(s, v.entry_date), absent: !!v.absent, hours: v.absent ? 0 : Number(v.hours),
      activities: v.activities.trim(), skills: v.skills.trim(), tools: v.tools.trim() };
    if (v.id) await safe(() => DB.update("log_entries", v.id, { ...row, status: "pending" }), "Entry updated and re-submitted");
    else {
      if (b.logs.some((l) => l.entry_date === v.entry_date)) return toast("You already have an entry for that date — edit it instead", true);
      await safe(() => DB.insert("log_entries", { ...row, student_id: me.id, status: "pending", supervisor_comment: "" }), "Entry saved");
    }
    setF(null); reload();
  };
  const del = async (id) => { if (window.confirm("Delete this entry?")) { await safe(() => DB.remove("log_entries", id), "Entry deleted"); reload(); } };

  return (
    <>
      <div className="row"><h1>Daily Logbook</h1><span className="spacer" /><button className="btn" onClick={() => exportLogCSV(b)}>Download logbook (CSV)</button></div>
      <div className="card">
        <h3>{form.id ? `Edit entry — ${fmtDay(form.entry_date)}` : "New entry"}</h3>
        <form id="logf" onSubmit={submit} noValidate>
          <div className="form-grid">
            <div><label>Date</label><input type="date" name="entry_date" required min={s.start_date} max={maxDate} value={form.entry_date} onChange={set("entry_date")} {...errProps(errs, "entry_date")} /><FieldError msg={errs.entry_date} /></div>
            <div><label>Hours worked</label><input type="number" name="hours" min="0" max="16" step="0.5" required disabled={form.absent} value={form.hours} onChange={set("hours")} {...errProps(errs, "hours")} /><FieldError msg={errs.hours} /></div>
          </div>
          <label style={{ display: "flex", gap: ".5rem", alignItems: "center", fontWeight: 500 }}>
            <input type="checkbox" name="absent" style={{ width: "auto" }} checked={form.absent} onChange={set("absent")} /> I was absent on this day (counts in the attendance register)</label>
          <label>{form.absent ? "Reason for absence" : "Activities carried out / work done"}</label>
          <textarea name="activities" required value={form.activities} onChange={set("activities")} {...errProps(errs, "activities")}
            placeholder={form.absent ? "e.g. Sick leave — attended the clinic (medical note submitted)" : "Describe the tasks you performed today in full sentences — what you built, observed or assisted with (at least 8 words)."} />
          {errs.activities ? <FieldError msg={errs.activities} /> : <div className="small muted">{form.absent ? "At least 3 words." : "At least 8 words, in full sentences."} {wc(form.activities)}</div>}
          <div className="form-grid">
            <div><label>Skills learnt</label><input name="skills" placeholder="e.g. SQL joins, soldering, AutoCAD drafting" value={form.skills} onChange={set("skills")} {...errProps(errs, "skills")} /><FieldError msg={errs.skills} /></div>
            <div><label>Tools / equipment used</label><input name="tools" placeholder="e.g. PostgreSQL, multimeter" value={form.tools} onChange={set("tools")} /></div>
          </div>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button className="btn primary" type="submit">Save entry</button>
            {form.id && <button className="btn" type="button" onClick={() => { setF(null); setErrs({}); }}>Cancel edit</button>}
            <span className="small muted">Entries go to your industry supervisor for approval. Approved entries are locked.</span>
          </div>
        </form>
      </div>
      <div id="weeks">
        {b.logs.length ? groupByWeek(b.logs).map(([w, ls]) => {
          const [a, z] = weekRange(s, w);
          return (
            <div key={w}>
              <div className="week-h"><h3 style={{ margin: 0 }}>Week {w}</h3><span className="muted small">{fmt(a)} – {fmt(z)} · {ls.length} entr{ls.length === 1 ? "y" : "ies"} · {ls.reduce((x, l) => x + Number(l.hours), 0)} hrs</span></div>
              {ls.map((l) => <LogEntry key={l.id} l={l} actions={l.status !== "approved" && <>
                <button className="btn sm" onClick={() => { setErrs({}); setF({ ...EMPTY_LOG, ...l, skills: l.skills || "", tools: l.tools || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                <button className="btn sm bad" onClick={() => del(l.id)}>Delete</button></>} />)}
            </div>);
        }) : <div className="empty" style={{ marginTop: "1rem" }}>No entries yet. Your first entry will appear here.</div>}
      </div>
    </>
  );
}

// ------------------------------------------------------------ weekly / monthly reports
function ReportForm({ b, st, existing, type, onClose, onSaved }) {
  const { me, safe, toast } = useApp();
  const s = b.student;
  const has = (t, n) => b.reports.some((r) => r.type === t && r.period_no === n);
  const monthsNow = Math.max(1, monthsBetween(D(s.start_date), today() < D(s.end_date) ? today() : D(s.end_date)));
  const max = type === "weekly" ? Math.max(1, st.weekNow) : monthsNow;
  const nums = [...Array(max).keys()].map((i) => i + 1);
  const def = existing ? existing.period_no : nums.find((n) => !has(type, n)) || max;
  const [v, setV] = useState({ period_no: def, summary: existing?.summary || "", challenges: existing?.challenges || "", lessons: existing?.lessons || "",
    dept_section: existing?.dept_section || "", project: existing?.project || "" });
  const [errs, setErrs] = useState({});
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: "" }); };
  const range = (type === "weekly" ? weekRange : monthRange)(s, Number(v.period_no));
  const optLabel = (n) => (type === "weekly" ? `Week ${n}` : monthName(monthRange(s, n)[0]));

  const draft = () => {
    const [a, z] = range;
    const ls = b.logs.filter((l) => l.entry_date >= a && l.entry_date <= z && !l.absent);
    if (!ls.length) return toast("No log entries in this period", true);
    const wk = b.reports.filter((r) => r.type === "weekly" && r.period_end >= a && r.period_start <= z);
    const summary = type === "monthly" && wk.length ? wk.map((r) => `Week ${r.period_no}: ${r.summary}`).join("\n") : ls.map((l) => `• ${fmtDay(l.entry_date)}: ${l.activities}`).join("\n");
    const sk = [...new Set(ls.flatMap((l) => (l.skills || "").split(/,\s*/)).filter(Boolean))];
    setV({ ...v, summary, lessons: v.lessons || (sk.length ? `During this period I gained skills in ${sk.length > 1 ? sk.slice(0, -1).join(", ") + " and " + sk.at(-1) : sk[0]}.` : "") });
  };
  const submit = async (e) => {
    e.preventDefault();
    const found = R.report({ ...v, type });
    setErrs(found);
    if (Object.keys(found).length) return focusFirstError(found, e.target);
    const row = { summary: v.summary.trim(), challenges: v.challenges.trim(), lessons: v.lessons.trim(), dept_section: v.dept_section.trim(), project: v.project.trim() };
    if (existing) await safe(() => DB.update("reports", existing.id, { ...row, status: "submitted" }), "Report re-submitted");
    else await safe(() => DB.insert("reports", { ...row, student_id: me.id, type, period_no: Number(v.period_no), period_start: range[0], period_end: range[1], status: "submitted", reviewer_comment: "", industry_comment: "" }), "Report submitted");
    onSaved();
  };

  return (
    <Modal onClose={onClose}>
      <h2>{existing ? "Edit" : "New"} {type === "weekly" ? "weekly record" : "monthly summary"}</h2>
      <form id="rf" onSubmit={submit} noValidate>
        <label>{type === "weekly" ? "Week" : "Month"}</label>
        <select name="period_no" disabled={!!existing} value={v.period_no} onChange={set("period_no")}>
          {nums.map((n) => <option key={n} value={n} disabled={!existing && has(type, n)}>{optLabel(n)}{!existing && has(type, n) ? " (submitted)" : ""}</option>)}
        </select>
        <div className="small muted">Period: {fmt(range[0])} – {fmt(range[1])}</div>
        {type === "weekly" && <div className="form-grid">
          <div><label>Dept/Section</label><input name="dept_section" value={v.dept_section} onChange={set("dept_section")} placeholder="e.g. Engineering / Software Development" {...errProps(errs, "dept_section")} /><FieldError msg={errs.dept_section} /></div>
          <div><label>Project/Job for the week</label><input name="project" value={v.project} onChange={set("project")} placeholder="e.g. Branch management module" {...errProps(errs, "project")} /><FieldError msg={errs.project} /></div>
        </div>}
        <label>{type === "weekly" ? "General description of work/achievement during week" : "Monthly summary of activities"}</label>
        <textarea name="summary" required style={{ minHeight: 120 }} value={v.summary} onChange={set("summary")} {...errProps(errs, "summary")} />
        {errs.summary ? <FieldError msg={errs.summary} /> : <div className="small muted">At least {type === "monthly" ? 50 : 25} words describing the work done. {wc(v.summary)}</div>}
        <button type="button" className="btn sm" id="draft" onClick={draft}>Draft from my log entries</button>
        <label>Challenges encountered</label><textarea name="challenges" value={v.challenges} onChange={set("challenges")} {...errProps(errs, "challenges")} /><FieldError msg={errs.challenges} />
        <label>Lessons learnt / skills gained</label><textarea name="lessons" value={v.lessons} onChange={set("lessons")} {...errProps(errs, "lessons")} /><FieldError msg={errs.lessons} />
        <div className="row" style={{ marginTop: "1rem" }}><button className="btn primary">Submit report</button><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export function Reports() {
  const { me } = useApp();
  const [b, reload] = useBundle(me.id);
  const [tab, setTab] = useState("weekly");
  const [form, setForm] = useState(null); // { type, existing }
  if (!b) return <Loading />;
  const st = stats(b);
  if (!st.configured) return <NeedPlacement />;
  const nextWeek = [...Array(st.weekNow).keys()].map((i) => i + 1).find((n) => !b.reports.some((r) => r.type === "weekly" && r.period_no === n));
  const rs = b.reports.filter((r) => r.type === tab).sort((a, z) => z.period_no - a.period_no);
  return (
    <>
      <div className="row"><h1>Weekly &amp; Monthly Reports</h1><span className="spacer" />
        <button className="btn primary" id="newW" onClick={() => setForm({ type: "weekly" })}>+ Weekly report</button>
        <button className="btn" id="newM" onClick={() => setForm({ type: "monthly" })}>+ Monthly report</button></div>
      <p className="muted">Weekly records are signed by your industry-based supervisor. Monthly summaries (one per calendar month) are commented on by your supervising officer (institution supervisor), with an additional comment from your industry-based supervisor.
        {nextWeek && <b> Week {nextWeek} report is due.</b>}</p>
      <div className="tabs">
        {["weekly", "monthly"].map((t) => <a key={t} href="#" className={tab === t ? "active" : ""} onClick={(e) => { e.preventDefault(); setTab(t); }}>{t === "weekly" ? `Weekly (${st.weekly.length})` : `Monthly (${st.monthly.length})`}</a>)}
      </div>
      {rs.length ? rs.map((r) => <ReportItem key={r.id} r={r} actions={r.status !== "approved" && <button className="btn sm" onClick={() => setForm({ type: r.type, existing: r })}>Edit</button>} />)
        : <div className="empty">No {tab} reports yet.</div>}
      {form && <ReportForm b={b} st={st} type={form.type} existing={form.existing} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </>
  );
}

// ------------------------------------------------------------ placement & bio-data
const PLACEMENT_FIELDS = ["matric_no", "institution", "faculty", "department", "course", "level", "company_name", "company_address", "company_sector",
  "company_size", "products", "org_structure", "start_date", "end_date", "siwes_phase", "photo", "org_chart"];

export function Placement() {
  const { me, refresh, safe, toast, name } = useApp();
  const [b, reload] = useBundle(me.id);
  const [v, setV] = useState(null);
  const [errs, setErrs] = useState({});
  if (!b) return <Loading />;
  const s = b.student;
  const form = v || { full_name: me.full_name || "", phone: me.phone || "", ...Object.fromEntries(PLACEMENT_FIELDS.map((k) => [k, s[k] ?? ""])), siwes_phase: s.siwes_phase || "SIWES I" };
  const set = (k) => (e) => { setV({ ...form, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: "" }); };
  const F = (k, label, type = "text", extra = {}) => <div><label>{label}</label><input name={k} type={type} value={form[k] || ""} onChange={set(k)} {...extra} {...errProps(errs, k)} /><FieldError msg={errs[k]} /></div>;
  const TA = (k, extra = {}) => <><textarea name={k} value={form[k] || ""} onChange={set(k)} {...extra} {...errProps(errs, k)} /><FieldError msg={errs[k]} /></>;

  const pickImage = async (k, e, w) => { const url = await safe(() => readImage(e.target.files[0], w)); setV({ ...form, [k]: url }); toast(`${k === "photo" ? "Photo" : "Chart"} ready — click Save details`); };
  const submit = async (e) => {
    e.preventDefault();
    const found = { ...R.personal(form, "student"), ...R.academic(form), ...R.placement(form), ...R.organization(form) };
    setErrs(found);
    if (Object.keys(found).length) { toast(`Please correct the ${Object.keys(found).length === 1 ? "highlighted field" : Object.keys(found).length + " highlighted fields"}`, true); return focusFirstError(found); }
    await safe(async () => {
      await DB.update("profiles", me.id, { full_name: form.full_name.trim(), phone: form.phone.trim() });
      await DB.update("students", me.id, Object.fromEntries(PLACEMENT_FIELDS.map((k) => [k, form[k] === "" && /date/.test(k) ? null : typeof form[k] === "string" ? form[k].trim() : form[k]])));
      // keep week numbers consistent if the start date changed
      if (s.start_date && s.start_date !== form.start_date)
        for (const l of b.logs) if (l.status !== "approved") await DB.update("log_entries", l.id, { week_no: weekOf(form, l.entry_date) });
    }, "Details saved");
    setV(null); reload(); refresh();
  };
  const saveSig = async (url) => { await safe(() => DB.update("profiles", me.id, { signature: url }), "Signature saved"); refresh(); };

  return (
    <>
      <h1>Placement &amp; Bio-data</h1>
      <InviteSupervisors />
      <p className="muted">Everything here is printed on the Student's Particulars, Organization Profile and Organization Structure pages of your logbook.</p>
      <form id="pf" onSubmit={submit} noValidate>
        <div className="card allow-pop">
          <h3>Student's particulars</h3>
          <div className="row" style={{ alignItems: "flex-start", gap: "1.25rem" }}>
            <div className="photo-box">{form.photo ? <img src={form.photo} alt="passport" /> : <>Passport<br />Photograph</>}</div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <label className="btn sm" style={{ margin: 0, fontWeight: 400 }}>Upload passport photograph<input type="file" accept="image/*" id="photoIn" hidden onChange={(e) => pickImage("photo", e, 360)} /></label>
              <p className="small muted">A clear head-and-shoulders photo. It is resized automatically.</p>
              <label>SIWES phase</label>
              <select name="siwes_phase" value={form.siwes_phase} onChange={set("siwes_phase")}><option>SIWES I</option><option>SIWES II</option></select>
            </div>
          </div>
          <div className="form-grid">
            {F("full_name", "Name", "text", { required: true })}{F("matric_no", "Matric No", "text", { required: true })}
            {F("department", "Department", "text", { required: true })}{F("course", "Course")}
            <div><label>Level</label><select name="level" value={form.level || ""} onChange={set("level")}>
              <option value="">— select —</option>{["100", "200", "300", "400", "500", "ND I", "ND II", "HND I", "HND II"].map((l) => <option key={l}>{l}</option>)}
              {form.level && !["100", "200", "300", "400", "500", "ND I", "ND II", "HND I", "HND II"].includes(form.level) && <option>{form.level}</option>}</select></div>
            {F("phone", "Phone No", "tel", { required: true, placeholder: "e.g. 0803 123 4567" })}
            {F("faculty", "Faculty")}
          </div>
          <label htmlFor="institution">Institution (university / polytechnic)</label>
          <div className={errs.institution ? "invalid" : ""}><InstitutionPicker value={form.institution} required onChange={(x) => { setV({ ...form, institution: x }); setErrs({ ...errs, institution: "" }); }} /></div>
          <FieldError msg={errs.institution} />
          <p className="small muted" style={{ marginTop: ".3rem" }}>Search by name, town or abbreviation. Covers federal, state and private universities, open &amp; online universities, and polytechnics. Not on the list? Type its name and pick "use what I typed".</p>
        </div>
        <div className="card">
          <h3>Organization / establishment in training</h3>
          <div className="form-grid">
            {F("company_name", "Name of Organization/Establishment", "text", { required: true })}{F("company_sector", "Type of Business")}
            <div><label>Size of Organization</label>
              <select name="company_size" value={form.company_size || ""} onChange={set("company_size")}>
                <option value="">— select —</option><option>Large</option><option>Medium</option><option>Small</option></select></div>
            {F("start_date", "Training start date", "date", { required: true })}{F("end_date", "Training end date", "date", { required: true })}
          </div>
          <label>Full Address of Organization/Establishment (detailed description)</label>
          {TA("company_address", { style: { minHeight: 60 } })}
          <label>Products / Jobs undertaken (one per line, up to 6)</label>
          {TA("products")}
          <label>Description of Organization Structure</label>
          {TA("org_structure", { style: { minHeight: 110 } })}
          <label>Organization chart (image)</label>
          <div className="row">
            <label className="btn sm" style={{ margin: 0, fontWeight: 400 }}>Upload chart<input type="file" accept="image/*" id="chartIn" hidden onChange={(e) => pickImage("org_chart", e, 1400)} /></label>
            {form.org_chart && <button type="button" className="btn sm" onClick={() => setV({ ...form, org_chart: "" })}>Remove chart</button>}
          </div>
          {form.org_chart && <div style={{ marginTop: ".5rem" }}><img src={form.org_chart} alt="Organization chart" style={{ maxWidth: "100%", maxHeight: 260, border: "1px solid var(--line)" }} /></div>}
          <p className="small muted">Name of supervisor in the organization is taken from your assigned industry-based supervisor: <b>{name(s.industry_supervisor_id)}</b>.</p>
        </div>
        <div className="card"><div className="row"><button className="btn primary">Save details</button><span className="small muted">Supervisors are assigned by the SIWES coordinator.</span></div></div>
      </form>
      <div className="card"><h3>Learner's signature</h3><SignaturePad current={me.signature} onSave={saveSig} /></div>
    </>
  );
}
