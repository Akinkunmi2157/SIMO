// =====================================================================
//  Template 2: Standard SIWES Report — for students of any institution.
//  No university name is printed anywhere on it.
// =====================================================================
import cfg from "../config";
import { useApp } from "../context";
import {
  CRITERIA, DAY_NAMES, SCORE_ROWS, STATUS, W, addDays, attendanceByMonth, weekDays, evalTotal, fmt, fmtDay, gradeWord, iso, monthName, ratingWord, score, stats, today, weekMonday,
} from "../lib/logic";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const KV = ({ rows }) => <table className="kv"><tbody>{rows.filter(Boolean).map(([k, v]) => <tr key={k}><td>{k}</td><td className="pre">{v || "—"}</td></tr>)}</tbody></table>;
const SigImg = ({ person }) => (person?.signature ? <img src={person.signature} alt="" style={{ height: 34, display: "block", margin: "0 auto 2px" }} /> : <div style={{ height: 36 }} />);

export default function StandardReport({ b, workDays = 5 }) {
  const { prof, name } = useApp();
  const s = b.student, p = b.profile, st = stats(b), sc = score(b, st);
  const ind = b.evals.find((e) => e.evaluator_role === "industry_supervisor");
  const sch = b.evals.find((e) => e.evaluator_role === "school_supervisor");
  const split = (v) => (v || "").split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  const skills = [...new Set(b.logs.flatMap((l) => split(l.skills)))], tools = [...new Set(b.logs.flatMap((l) => split(l.tools)))];
  // every week from week 1 up to the current week (or the last week with entries)
  const weeks = Math.max(Math.min(st.weekNow, st.totalWeeks), ...b.logs.map((l) => l.week_no), ...st.weekly.map((r) => r.period_no), 0);
  const title = (x) => x.charAt(0) + x.slice(1).toLowerCase();
  const att = attendanceByMonth(b);
  const supWithOrg = (id) => `${name(id)}${prof(id)?.organisation ? ", " + prof(id).organisation : ""}`;

  const weekly = [];
  for (let w = 1; w <= weeks; w++) {
    const ls = b.logs.filter((l) => l.week_no === w);
    const rep = st.weekly.find((r) => r.period_no === w);
    const ws = weekMonday(s, w);
    const days = weekDays(ws, ls, workDays);
    const lastDay = iso(addDays(ws, days[days.length - 1]));
    weekly.push(
      <div key={w} className="std-week">
        <h3>Week {w} <span style={{ fontWeight: 400 }}>— {title(DAY_NAMES[days[0]])} {fmt(iso(ws))} to {title(DAY_NAMES[days[days.length - 1]])} {fmt(lastDay)}</span></h3>
        <table className="std-days"><thead><tr><th style={{ width: "17%" }}>Day / date</th><th>Description of work done</th><th style={{ width: "19%" }}>Skills / tools</th><th style={{ width: "6%" }}>Hrs</th><th style={{ width: "11%" }}>Status</th></tr></thead>
          <tbody>
            {days.map((i) => {
              const d = iso(addDays(ws, i)), l = ls.find((x) => x.entry_date === d);
              const out = d < s.start_date || d > s.end_date;
              return (
                <tr key={i} className={out ? "out" : ""}>
                  <td><b>{title(DAY_NAMES[i])}</b><br /><span className="small">{fmt(d)}</span></td>
                  <td className="pre">{l ? <>{l.absent && <b>Absent — </b>}{l.activities}{l.supervisor_comment && <><br /><i>Supervisor: {l.supervisor_comment}</i></>}</> : out ? <i>Outside training period</i> : ""}</td>
                  <td>{l && [l.skills, l.tools].filter(Boolean).join("; ")}</td><td>{l?.hours ?? ""}</td><td>{l ? STATUS[l.status] : ""}</td></tr>);
            })}
            <tr><td colSpan="3" className="right"><b>Total hours for the week</b></td><td colSpan="2"><b>{ls.reduce((x, l) => x + Number(l.hours), 0)}</b></td></tr>
          </tbody></table>
        {rep ? <KV rows={[rep.dept_section && ["Dept/Section", rep.dept_section], rep.project && ["Project/Job for the week", rep.project], ["Weekly summary", rep.summary],
          rep.challenges && ["Challenges", rep.challenges], rep.lessons && ["Lessons learnt", rep.lessons], ["Industry supervisor's remark", `${rep.reviewer_comment || "—"} [${STATUS[rep.status]}]`]]} />
          : <p><i>Weekly report not submitted.</i></p>}
      </div>);
  }

  return (
    <div className="report" id="report">
      <div className="cover">
        <div className="crest">{s.photo ? <img src={s.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} /> : <span style={{ fontSize: 13 }}>SIWES</span>}</div>
        <div className="prog">{cfg.PROGRAMME_NAME}{s.siwes_phase ? ` — ${s.siwes_phase}` : ""}</div>
        <div className="title">INDUSTRIAL TRAINING REPORT &amp; LOGBOOK</div>
        <p style={{ fontSize: 15, margin: "18px 0 4px" }}><b>{p.full_name}</b></p>
        <p style={{ margin: "2px 0" }}>{s.matric_no}</p>
        <p style={{ margin: "2px 0" }}>{[s.course || s.department, s.level ? s.level + " Level" : ""].filter(Boolean).join(", ")}</p>
        <p style={{ margin: "18px 0 2px" }}>Undertaken at <b>{s.company_name || "—"}</b></p>
        <p style={{ margin: "2px 0" }}>{fmt(s.start_date)} – {fmt(s.end_date)} ({st.totalWeeks} weeks)</p>
        <p style={{ marginTop: 22, fontSize: 12 }}>Generated on {fmt(iso(today()))}</p>
      </div>

      <h2>Section A — Student bio-data</h2>
      <KV rows={[["Full name", p.full_name], ["Matriculation number", s.matric_no], ["Faculty", s.faculty], ["Department", s.department], ["Course of study", s.course], ["Level", s.level], ["Email", p.email], ["Phone", p.phone]]} />

      <h2>Section B — Placement details</h2>
      <KV rows={[["Organisation", s.company_name], ["Address", s.company_address], ["Type of business", s.company_sector], ["Size of organisation", s.company_size],
        ["Training period", `${fmt(s.start_date)} – ${fmt(s.end_date)}`], ["Duration", `${st.totalWeeks} weeks (${st.totalDays} working days)`],
        ["Industry-based supervisor", supWithOrg(s.industry_supervisor_id)], ["Institution-based supervisor", supWithOrg(s.school_supervisor_id)]]} />
      {s.products && <><h3>Products / jobs undertaken</h3><ol>{s.products.split(/\n+/).filter((x) => x.trim()).map((x, i) => <li key={i}>{x}</li>)}</ol></>}
      {(s.org_structure || s.org_chart) && <><h3>Organisation structure</h3><p className="pre">{s.org_structure}</p>
        {s.org_chart && <img src={s.org_chart} alt="" style={{ maxWidth: "100%", maxHeight: 300 }} />}</>}

      <h2>Section C — Training summary and attendance</h2>
      <table><thead><tr><th>Indicator</th><th>Value</th></tr></thead><tbody>
        <tr><td>Working days elapsed to date</td><td>{st.expected} of {st.totalDays}</td></tr>
        <tr><td>Days present / absent (recorded)</td><td>{st.present} / {st.absent} (attendance {st.attendance}%)</td></tr>
        <tr><td>Entries approved / pending / rejected</td><td>{st.approved} / {st.pending} / {st.rejected}</td></tr>
        <tr><td>Total hours recorded</td><td>{st.hours}</td></tr>
        <tr><td>Weekly reports submitted (approved)</td><td>{st.weekly.length} ({st.weekly.filter((r) => r.status === "approved").length}) of {st.weekNow} weeks</td></tr>
        <tr><td>Monthly reports submitted (approved)</td><td>{st.monthly.length} ({st.monthly.filter((r) => r.status === "approved").length})</td></tr>
      </tbody></table>
      <h3>Attendance by month</h3>
      <table><thead><tr><th>Month</th><th>Days present</th><th>Days absent</th><th>Reason(s)</th></tr></thead><tbody>
        {MONTHS.map((m, i) => att[i] && <tr key={m}><td>{m}</td><td>{att[i].present}</td><td>{att[i].absent}</td><td>{att[i].reasons.join("; ") || "—"}</td></tr>)}
      </tbody></table>
      <h3>Skills acquired</h3><p>{skills.length ? skills.join(", ") : "—"}</p>
      <h3>Tools and equipment used</h3><p>{tools.length ? tools.join(", ") : "—"}</p>

      <h2 className="page-break">Section D — Daily logbook and weekly reports</h2>
      {weekly.length ? weekly : <p><i>No logbook entries recorded.</i></p>}

      <h2>Section E — Monthly reports</h2>
      {st.monthly.length ? st.monthly.slice().sort((a, z) => a.period_no - z.period_no).map((r) => (
        <div key={r.id}>
          <h3>{monthName(r.period_start)} ({fmt(r.period_start)} – {fmt(r.period_end)})</h3>
          <KV rows={[["Summary", r.summary], ["Challenges", r.challenges], ["Lessons learnt", r.lessons], ["Institution supervisor's remark", `${r.reviewer_comment || "—"} [${STATUS[r.status]}]`], ["Industry supervisor's additional comment", r.industry_comment]]} />
        </div>)) : <p><i>No monthly reports submitted.</i></p>}

      <h2 className="page-break">Section F — End of training evaluation</h2>
      <p className="small">Performance rating: Outstanding = 6 marks, Satisfactory = 5 marks, Poor = 3 marks.</p>
      <table><thead><tr><th>Assessment area</th><th style={{ width: "24%" }}>Industry supervisor</th><th style={{ width: "24%" }}>Supervising lecturer</th></tr></thead><tbody>
        {CRITERIA.map(([k, l], i) => <tr key={k}><td>{i + 1}. {l}</td><td>{ind ? `${ratingWord(ind[k])} (${ind[k]})` : "—"}</td><td>{sch ? `${ratingWord(sch[k])} (${sch[k]})` : "—"}</td></tr>)}
        <tr><td><b>Total</b></td><td><b>{ind ? `${evalTotal(ind)} / 60 (${sc.ind}%)` : "Not yet evaluated"}</b></td><td><b>{sch ? `${evalTotal(sch)} / 60 (${sc.sch}%)` : "Not yet evaluated"}</b></td></tr>
      </tbody></table>
      <KV rows={[["Industry supervisor's comment", ind?.remarks], ["Supervising lecturer's comment", sch?.remarks], ["Overall comment — industry", ind?.overall_comment], ["Overall comment — institution", sch?.overall_comment]]} />

      <h2>Section G — Scoring sheet</h2>
      <table><thead><tr><th>Component</th><th>Marks</th></tr></thead><tbody>
        {SCORE_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td>{k === "report" && sc.reportScore === null ? "Pending" : `${sc.marks[k]} / ${W[k]}`}</td></tr>)}
        <tr><td className="right"><b>Total score</b></td><td><b>{sc.final} / 100</b></td></tr>
      </tbody></table>
      <p>Grade: <span className="grade">{sc.grade}</span> &nbsp;({gradeWord[sc.grade]}){!sc.complete && <> — <i>provisional</i></>}</p>
      <p className="small">Grading scale: A 70–100, B 60–69, C 50–59, D 45–49, E 40–44, F below 40.</p>
      {b.assessment?.committee_members && <p><b>Assessment committee:</b> {b.assessment.committee_members.split(/\n+/).join(", ")}</p>}

      <h2>Section H — Certification</h2>
      <p>I certify that the information recorded in this logbook is a true account of the industrial training I undertook.</p>
      <div className="sig">
        <div><SigImg person={p} />{p.full_name}<br />Student's signature &amp; date</div>
        <div><SigImg person={prof(s.industry_supervisor_id)} />{name(s.industry_supervisor_id)}<br />Industry supervisor's signature, stamp &amp; date</div>
        <div><SigImg person={prof(s.school_supervisor_id)} />{name(s.school_supervisor_id)}<br />Institution supervisor's signature &amp; date</div>
      </div>
      <div className="sig" style={{ gridTemplateColumns: "1fr", maxWidth: 300, marginLeft: "auto" }}><div><div style={{ height: 36 }} />SIWES Coordinator's signature &amp; date</div></div>
    </div>
  );
}
