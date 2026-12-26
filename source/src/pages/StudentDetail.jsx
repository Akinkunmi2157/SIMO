// One student's file, as seen by a supervisor or the coordinator (tabs)
import { useState } from "react";
import DB from "../lib/db";
import { useApp, useBundle } from "../context";
import { CRITERIA, RATING, W, fmt, fmtDay, fmtTime, groupByWeek, periodLabel, score, stats, weekRange } from "../lib/logic";
import { FieldError, Loading, LogEntry, Modal, ProgressCards, ReportItem, ScoreTable, Text, Thread, errProps } from "../components/ui";
import * as R from "../lib/rules";
import { focusFirstError } from "../lib/validate";
import TrainingReport from "./TrainingReport";

// Approve / reject / comment dialog
function ReviewModal({ table, item, act, onClose, onDone }) {
  const { me, safe } = useApp();
  const label = { approved: "Approve", rejected: "Reject entry", needs_revision: "Return for revision", comment: "Add comment", industry_comment: "Additional comment by industry-based supervisor" }[act];
  const needText = act === "rejected" || act === "needs_revision";
  const field = act === "industry_comment" ? "industry_comment" : table === "reports" ? "reviewer_comment" : "supervisor_comment";
  const [c, setC] = useState(item[field] || "");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    const m = R.reviewComment(c, act);
    if (m) return setErr(m);
    const now = new Date().toISOString();
    const patch = act === "industry_comment" ? { industry_comment: c.trim(), industry_comment_by: me.id, industry_comment_at: now }
      : { [field]: c.trim(), reviewed_by: me.id, reviewed_at: now, ...(act !== "comment" ? { status: act } : {}) };
    await safe(() => DB.update(table, item.id, patch), "Saved");
    onDone();
  };
  return (
    <Modal onClose={onClose}>
      <h2>{label}</h2>
      <p className="muted small">{table === "reports" ? `${periodLabel(item)} ${item.type === "weekly" ? "record" : "summary"}` : `Log entry for ${fmtDay(item.entry_date)}`}</p>
      <form id="rv" onSubmit={submit} noValidate>
        <label>Comment {needText ? "(required — tell the student what to fix)" : act === "approved" ? "(optional)" : ""}</label>
        <textarea name="comment" required={act !== "approved"} value={c} className={err ? "invalid" : ""} onChange={(e) => { setC(e.target.value); setErr(""); }}
          placeholder={needText ? "e.g. Please describe the specific tasks you carried out on the payments module, not just 'coding'." : "Write a clear comment for the student."} />
        <FieldError msg={err} />
        <div className="row" style={{ marginTop: "1rem" }}>
          <button className={`btn ${act === "approved" ? "ok" : needText ? "bad" : "primary"}`}>{act === "industry_comment" ? "Save comment" : label}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function EvaluationTab({ b, sc, reload }) {
  const { me, name, safe } = useApp();
  const isInd = me.role === "industry_supervisor";
  const mine = b.evals.find((e) => e.evaluator_role === me.role);
  const other = b.evals.find((e) => e.evaluator_role !== me.role);
  const [v, setV] = useState(() => ({ remarks: mine?.remarks || "", overall_comment: mine?.overall_comment || "", ...Object.fromEntries(CRITERIA.map(([k]) => [k, mine ? Number(mine[k]) : null])) }));
  const total = CRITERIA.reduce((a, [k]) => a + Number(v[k] || 0), 0);
  const [errs, setErrs] = useState({});
  const submit = async (e) => {
    e.preventDefault();
    const unrated = CRITERIA.filter(([k]) => !v[k]).length;
    const found = { ...(unrated ? { rating: `Rate all ${CRITERIA.length} criteria — ${unrated} still unrated.` } : {}), ...R.evaluation(v) };
    setErrs(found);
    if (Object.keys(found).length) return focusFirstError(found, e.target);
    const row = { ...v, remarks: v.remarks.trim(), overall_comment: v.overall_comment.trim(), updated_at: new Date().toISOString() };
    if (mine) await safe(() => DB.update("evaluations", mine.id, row), "Evaluation updated");
    else await safe(() => DB.insert("evaluations", { ...row, student_id: b.student.id, evaluator_id: me.id, evaluator_role: me.role }), "Evaluation submitted");
    reload();
  };
  return (
    <div className="grid g2">
      <form className="card" id="evf" onSubmit={submit} noValidate>
        <h3>End of Industrial Training Evaluation</h3>
        <p className="small muted">{isInd ? "Industry-based supervisor" : "Supervising lecturer"} · Performance rating: Outstanding 6 marks, Satisfactory 5 marks, Poor 3 marks. Counts for {isInd ? W.industry : W.lecturer} marks on the scoring sheet.</p>
        <table className="t rating"><thead><tr><th />{RATING.map(([val, l]) => <th key={val} className="c">{l}<br />{val} marks</th>)}</tr></thead><tbody>
          {CRITERIA.map(([k, l], i) => (
            <tr key={k}><td>{i + 1}. {l}</td>{RATING.map(([val]) => (
              <td key={val} className="c"><input type="radio" name={k} value={val} required checked={v[k] === val} onChange={() => setV({ ...v, [k]: val })} /></td>))}</tr>))}
        </tbody></table>
        <div className="small">Total: <b>{total} / 60</b></div>
        <FieldError msg={errs.rating} />
        <label>{isInd ? "Industry-based supervisor's comment" : "Supervising lecturer's comment"}</label>
        <textarea name="remarks" required placeholder="Comment on the learner's performance, conduct and areas for improvement" value={v.remarks} onChange={(e) => { setV({ ...v, remarks: e.target.value }); setErrs({ ...errs, remarks: "" }); }} {...errProps(errs, "remarks")} />
        {errs.remarks ? <FieldError msg={errs.remarks} /> : <div className="small muted">At least 10 words.</div>}
        <label>Overall comment (printed on the Attendance Register page)</label>
        <textarea name="overall_comment" placeholder="Overall comment on attendance and conduct during the training" value={v.overall_comment} onChange={(e) => { setV({ ...v, overall_comment: e.target.value }); setErrs({ ...errs, overall_comment: "" }); }} {...errProps(errs, "overall_comment")} />
        <FieldError msg={errs.overall_comment} />
        <div className="row" style={{ marginTop: "1rem" }}><button className="btn primary">{mine ? "Update evaluation" : "Submit evaluation"}</button>
          {mine && <span className="small muted">Last saved {fmtTime(mine.updated_at || mine.created_at)}</span>}</div>
      </form>
      <div className="card"><h3>Scoring sheet (current)</h3><ScoreTable sc={sc} />
        {other && <><h3 style={{ marginTop: "1rem" }}>Other supervisor's comment</h3><div className="feedback"><Text>{other.remarks}</Text><br /><span className="small muted">— {name(other.evaluator_id)}</span></div></>}
      </div>
    </div>
  );
}

function ScoringTab({ b, sc, reload }) {
  const { me, safe } = useApp();
  const a = b.assessment || {};
  const [v, setV] = useState({ report_score: a.report_score ?? "", committee_members: a.committee_members || "" });
  const [errs, setErrs] = useState({});
  const submit = async (e) => {
    e.preventDefault();
    const found = R.V.check({ report_score: () => R.V.score(v.report_score), committee_members: () => R.committee(v.committee_members) });
    setErrs(found);
    if (Object.keys(found).length) return focusFirstError(found, e.target);
    await safe(() => DB.upsert("assessments", { student_id: b.student.id, report_score: Number(v.report_score), committee_members: v.committee_members.trim(), entered_by: me.id, updated_at: new Date().toISOString() }, "student_id"), "Scoring sheet saved");
    reload();
  };
  return (
    <div className="grid g2">
      <form className="card" id="scf" onSubmit={submit} noValidate>
        <h3>Scoring sheet by Assessment Committee</h3>
        <p className="small muted">For official use by the university. Attendance, Log Book and both supervisors' assessments are calculated automatically; the committee enters the End of Training Report score.</p>
        <label>Student's End of Training Report score (%)</label>
        <input type="number" name="report_score" min="0" max="100" required value={v.report_score} onChange={(e) => { setV({ ...v, report_score: e.target.value }); setErrs({}); }} {...errProps(errs, "report_score")} />
        <FieldError msg={errs.report_score} />
        <label>Names of members of the Assessment Committee (one per line)</label>
        <textarea name="committee_members" placeholder={"e.g. Prof. Ngozi Okeke\nDr. Musa Ibrahim"} value={v.committee_members} onChange={(e) => { setV({ ...v, committee_members: e.target.value }); setErrs({}); }} {...errProps(errs, "committee_members")} />
        <FieldError msg={errs.committee_members} />
        <div style={{ marginTop: "1rem" }}><button className="btn primary">Save scoring sheet</button></div>
      </form>
      <div className="card"><h3>Scores</h3><ScoreTable sc={sc} /></div>
    </div>
  );
}

export default function StudentDetail({ sid, tab }) {
  const { me, name, safe } = useApp();
  const [b, reload] = useBundle(sid);
  const [review, setReview] = useState(null); // { table, item, act }
  if (!b) return <Loading />;
  const s = b.student, st = stats(b), sc = score(b, st);
  const isInd = me.role === "industry_supervisor", isSch = me.role === "school_supervisor", isAdmin = me.role === "admin";
  const tabs = [["logbook", `Logbook (${st.pending} pending)`], ["reports", `Reports (${st.repPending} pending)`],
    ...(isAdmin ? [["scoring", "Scoring sheet"]] : [["evaluation", "End-of-training evaluation"]]), ["messages", "Messages"], ["report", "Training report"]];
  if (!tabs.some(([k]) => k === tab)) tab = "logbook";
  const open = (table, item, act) => setReview({ table, item, act });

  const approveAll = async () => {
    if (!window.confirm(`Approve all ${st.pending} pending entries?`)) return;
    await safe(async () => {
      for (const l of b.logs.filter((x) => x.status === "pending")) await DB.update("log_entries", l.id, { status: "approved", reviewed_by: me.id, reviewed_at: new Date().toISOString() });
    }, "Entries approved");
    reload();
  };
  const canReviewLogs = isInd || isAdmin;
  const canReviewReport = (r) => isAdmin || (isInd && r.type === "weekly") || (isSch && r.type === "monthly");

  return (
    <>
      <a href="#/dashboard" className="small">← Back</a>
      <div className="row" style={{ margin: ".4rem 0 .2rem" }}><h1 style={{ margin: 0 }}>{b.profile.full_name}</h1><span className="pill role">{s.matric_no || "No matric no."}</span></div>
      <p className="muted" style={{ marginTop: 0 }}>{s.course || s.department} · {s.company_name || "No placement yet"} · {fmt(s.start_date)} – {fmt(s.end_date)} · Industry: {name(s.industry_supervisor_id)} · Institution: {name(s.school_supervisor_id)}</p>
      <ProgressCards st={st} />
      <div className="tabs" style={{ marginTop: "1rem" }}>{tabs.map(([k, l]) => <a key={k} href={`#/student/${sid}/${k}`} className={k === tab ? "active" : ""}>{l}</a>)}</div>
      <div id="tab">
        {tab === "logbook" && <>
          {canReviewLogs && st.pending > 0 && <div className="row" style={{ marginBottom: ".5rem" }}><span className="muted">{st.pending} entr{st.pending === 1 ? "y" : "ies"} awaiting approval</span><span className="spacer" /><button className="btn ok sm" id="approveAll" onClick={approveAll}>Approve all pending</button></div>}
          {b.logs.length ? groupByWeek(b.logs).map(([w, ls]) => {
            const [a, z] = weekRange(s, w);
            return <div key={w}>
              <div className="week-h"><h3 style={{ margin: 0 }}>Week {w}</h3><span className="muted small">{fmt(a)} – {fmt(z)}</span></div>
              {ls.map((l) => <LogEntry key={l.id} l={l} actions={canReviewLogs && <>
                {l.status !== "approved" && <button className="btn sm ok" data-act="approved" onClick={() => open("log_entries", l, "approved")}>Approve</button>}
                {l.status === "pending" && <button className="btn sm bad" data-act="rejected" onClick={() => open("log_entries", l, "rejected")}>Reject</button>}
                <button className="btn sm" data-act="comment" onClick={() => open("log_entries", l, "comment")}>Comment</button></>} />)}
            </div>;
          }) : <div className="empty">The student has not logged any activity yet.</div>}
        </>}

        {tab === "reports" && <>
          <p className="muted small">Weekly records are signed off by the industry-based supervisor. Monthly summaries get the supervising officer's (institution) comment and an additional comment from the industry-based supervisor.</p>
          {b.reports.length ? b.reports.slice().sort((a, z) => (a.type === z.type ? z.period_no - a.period_no : a.type === "weekly" ? -1 : 1)).map((r) => (
            <ReportItem key={r.id} r={r} actions={<>
              {canReviewReport(r) && r.status !== "approved" && <>
                <button className="btn sm ok" data-act="approved" onClick={() => open("reports", r, "approved")}>Approve</button>
                <button className="btn sm bad" data-act="needs_revision" onClick={() => open("reports", r, "needs_revision")}>Return for revision</button></>}
              {(isInd || isAdmin) && r.type === "monthly" && <button className="btn sm" data-act="industry_comment" onClick={() => open("reports", r, "industry_comment")}>{r.industry_comment ? "Edit" : "Add"} additional comment</button>}
            </>} />)) : <div className="empty">No reports submitted yet.</div>}
        </>}

        {tab === "evaluation" && <EvaluationTab key={b.evals.length} b={b} sc={sc} reload={reload} />}
        {tab === "scoring" && <ScoringTab b={b} sc={sc} reload={reload} />}
        {tab === "messages" && <Thread b={b} reload={reload} />}
        {tab === "report" && <TrainingReport sid={sid} bundle={b} />}
      </div>
      {review && <ReviewModal {...review} onClose={() => setReview(null)} onDone={() => { setReview(null); reload(); }} />}
    </>
  );
}
