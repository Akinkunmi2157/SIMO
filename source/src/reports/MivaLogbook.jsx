// =====================================================================
//  Template 1: MIVA Open University Field Practicum Log Book
//  A page-for-page replica of the official logbook (A4).
// =====================================================================
import cfg from "../config";
import { useApp } from "../context";
import { CRITERIA, D, DAY_NAMES, RATING, SCORE_ROWS, W, addDays, attendanceByMonth, evalTotal, fmt, iso, score, stats, weekDays, weekMonday } from "../lib/logic";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// A label followed by a dotted line with the filled-in value
const F = ({ k, children, style }) => <div className="f" style={style}><span className="k">{k}</span><span className="v">{children}</span></div>;
// Several dotted lines of free text
const DL = ({ text, n, children }) => <div className="dl pre" style={{ minHeight: `${n * 6.6}mm` }}>{text || ""}{children}</div>;
const T = ({ children, cls = "" }) => <h2 className={`t ${cls}`}>{children}</h2>;
const B = { fontWeight: 600 };

function Sig({ person, when }) {
  return <>{person?.signature && <img className="sg" src={person.signature} alt="signature" />}
    {when && <span> {fmt(when, { day: "2-digit", month: "2-digit", year: "numeric" })}</span>}</>;
}

function Page({ n, cls = "", noFoot, children }) {
  return (
    <section className={`pg ${cls}`}>
      {children}
      {!noFoot && <div className="foot"><img src={cfg.LOGO_FOOTER} alt="" /><span>{n}</span></div>}
    </section>
  );
}

export default function MivaLogbook({ b, workDays = 6 }) {
  const { prof } = useApp();
  const s = b.student, p = b.profile, st = stats(b), sc = score(b, st);
  const ind = b.evals.find((e) => e.evaluator_role === "industry_supervisor");
  const sch = b.evals.find((e) => e.evaluator_role === "school_supervisor");
  const indSup = prof(s.industry_supervisor_id);
  const lastWeek = Math.max(st.weekNow, ...b.logs.map((l) => l.week_no), ...st.weekly.map((r) => r.period_no), 0);
  const att = attendanceByMonth(b);
  const prods = (s.products || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const size = (x) => (s.company_size ? (s.company_size === x ? <b className="fv">{x}</b> : <s>{x}</s>) : x);
  const yrs = [...new Set([s.start_date, s.end_date].filter(Boolean).map((d) => d.slice(0, 4)))].join("/");
  const members = (b.assessment?.committee_members || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);

  // Group weeks by the calendar month of each week's ending (Friday or Saturday)
  const groups = [];
  for (let w = 1; w <= lastWeek; w++) {
    const ws = weekMonday(s, w), we = addDays(ws, workDays - 1);
    const key = we.getFullYear() * 12 + we.getMonth();
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) groups.push((g = { key, date: new Date(we.getFullYear(), we.getMonth(), 1, 12), weeks: [] }));
    g.weeks.push({ w, ws, we });
  }

  let n = 0; // page number (the cover is page 0 and carries no number)
  const pages = [];

  // ---------- Cover
  pages.push(
    <Page key="cover" n={n++} cls="cover" noFoot>
      <div className="cv-top"><div className="cv-inst">MIVA OPEN UNIVERSITY</div><img className="cv-logo" src={cfg.LOGO_COVER} alt="" /></div>
      <div className="cv-bot"><div className="cv-t1">{String(cfg.LOGBOOK_TITLE).toUpperCase()}</div><div className="cv-t2">{cfg.LOGBOOK_SUBTITLE}</div></div>
    </Page>);

  // ---------- Student's particulars
  pages.push(
    <Page key="particulars" n={n++}>
      <div className="pp">{s.photo && <img src={s.photo} alt="Passport photograph" />}</div>
      <div className="pp-cap">Passport Photograph</div>
      <h3 className="sp">STUDENT’S PARTICULARS</h3>
      <div className="pt">
        <F k="Name:">{p.full_name}</F><F k="Matric No:">{s.matric_no}</F><F k="Department:">{s.department}</F>
        <div className="two"><F k="Course:">{s.course}</F><F k="Level:">{s.level}</F></div>
        <div className="two"><F k="Phone No:">{p.phone}</F><F k="E-mail:">{p.email}</F></div>
        <F k="Name of Organization/Establishment in Training:">{s.company_name}</F><F k="" />
        <F k="Name of Supervisor in the Organization/Establishment:">{indSup?.full_name}</F><F k="" />
        <F k="Full Address of Organization/Establishment (Detailed Description):" />
        <DL text={s.company_address} n={2} />
      </div>
    </Page>);

  // ---------- How to use
  pages.push(
    <Page key="how" n={n++}>
      <T cls="sm">HOW TO USE THE TRAINING LOG BOOK</T>
      <ol className="how">
        <li>This book serves as a guide for students to maintain accurate records of their training experiences, detailing the departments and sections they have worked in along with the corresponding duration.</li>
        <li>Trainee learners are required to diligently document their weekly activities, providing clear descriptions accompanied by sketches and diagrams as needed.</li>
        <li>The submission of the log book to industry-based supervisors is a weekly obligation for learners, who must seek comments and obtain signatures.</li>
        <li>Regular assessments by the training coordinator will be conducted to verify the quality of training received, with comments recorded in the designated space at the end of this book.</li>
      </ol>
    </Page>);

  // ---------- SIWES I / SIWES II divider
  pages.push(<Page key="divider" n={n++} noFoot><div className="divider">{s.siwes_phase || "SIWES I"}</div></Page>);

  // ---------- Attendance register + overall comment
  pages.push(
    <Page key="attendance" n={n++}>
      <T>ATTENDANCE REGISTER</T>
      <table className="att">
        <thead><tr><th className="mo" style={{ fontSize: "12pt" }}>Month</th><th>NUMBER OF WORKING DAYS PRESENT</th><th>NUMBER OF DAYS ABSENT</th><th>REASON(S) GIVEN</th></tr></thead>
        <tbody>{MONTHS.map((m, i) => (
          <tr key={m}><td className="mo">{m}</td><td className="c">{att[i]?.present ?? ""}</td><td className="c">{att[i]?.absent ?? ""}</td><td className="rs">{att[i]?.reasons.join("; ")}</td></tr>))}
        </tbody>
      </table>
      <T cls="oc">Overall Comment</T>
      <div className="lbl">By Industry Based Supervisor</div><DL text={ind?.overall_comment} n={4} />
      <div className="lbl">By University Based Supervisor</div><DL text={sch?.overall_comment} n={4} />
    </Page>);

  // ---------- Organization profile
  pages.push(
    <Page key="org" n={n++}>
      <T cls="oc">Organization Profile</T>
      <F k="Name of Establishment">{s.company_name}</F><F k="Location/Address">{s.company_address}</F>
      <div className="f"><span className="k">Size of Organization: {size("Large")}/{size("Medium")}/{size("Small")}</span></div>
      <div className="f"><span className="k">(Delete as necessary)</span></div>
      <div className="lbl" style={{ marginTop: "9mm" }}>PRODUCTS/JOBS UNDERTAKEN</div>
      {[0, 1, 2, 3, 4, 5].map((i) => <F key={i} k={`${i + 1}.`}>{prods[i]}</F>)}
      {prods.length > 6 && <F k="">{prods.slice(6).join("; ")}</F>}
    </Page>);

  // ---------- Organization structure
  pages.push(
    <Page key="structure" n={n++}>
      <h3 className="os">Description of Organization Structure (With Chart)</h3>
      <div className="free pre">{s.org_structure}</div>
      {s.org_chart && <div className="chart"><img src={s.org_chart} alt="Organization chart" /></div>}
    </Page>);

  // ---------- Each month: weekly records, monthly summary, additional comment
  groups.forEach((g) => {
    g.weeks.forEach(({ w, ws, we }) => {
      const rep = st.weekly.find((r) => r.period_no === w);
      const reviewer = rep?.reviewed_by ? prof(rep.reviewed_by) : null;
      pages.push(
        <Page key={`w${w}`} n={n++} cls="weekly">
          <T>WEEKLY RECORD OF ACTIVITIES</T>
          <div className="f we"><span className="k b">WEEK ENDING:</span><span className="v" style={{ flex: "0 0 62mm" }}>{fmt(iso(we), { day: "numeric", month: "long", year: "numeric" })}</span></div>
          <table className="wk">
            <thead><tr><th style={{ width: "25%" }}>DAY/DATE</th><th>DESCRIPTION OF WORK DONE</th></tr></thead>
            <tbody>{weekDays(ws, b.logs, workDays).map((i) => {
              const dn = DAY_NAMES[i], d = iso(addDays(ws, i)), l = b.logs.find((x) => x.entry_date === d);
              const inPeriod = d >= s.start_date && d <= s.end_date;
              return (
                <tr key={dn}>
                  <td className="day"><b>{dn}</b>{inPeriod && <div className="dd">{fmt(d, { day: "2-digit", month: "2-digit", year: "numeric" })}</div>}</td>
                  <td className="desc pre">{l && (l.absent ? <><b>ABSENT</b> — {l.activities}</> : l.activities)}</td>
                </tr>);
            })}</tbody>
          </table>
          <div className="lbl b">General Description of work/achievement during week:</div>
          <DL text={rep?.summary} n={4}><span className="hint">(include sketches, diagrams and graph where necessary)</span></DL>
          <F k="Dept/Section" style={B}>{rep?.dept_section}</F>
          <F k="Project/Job for the week" style={B}>{rep?.project}</F>
          <div className="two b"><F k="Learner’s Signature">{rep && <Sig person={p} />}</F><F k="Date">{rep && fmt(rep.created_at)}</F></div>
          <div className="lbl b" style={{ marginTop: "6mm" }}>INDUSTRY – BASED SUPERVISOR’S COMMENT</div>
          <DL text={rep?.reviewer_comment} n={3} />
          <div className="two b"><F k="NAME">{reviewer?.full_name}</F><F k="Signature/Date">{reviewer && <Sig person={reviewer} when={rep.reviewed_at} />}</F></div>
        </Page>);
    });

    const mr = st.monthly.find((r) => { const d = D(r.period_start); return d.getFullYear() === g.date.getFullYear() && d.getMonth() === g.date.getMonth(); });
    const so = mr?.reviewed_by ? prof(mr.reviewed_by) : null, ic = mr?.industry_comment_by ? prof(mr.industry_comment_by) : null;
    pages.push(
      <Page key={`m${g.key}`} n={n++} cls="monthly">
        <T>MONTHLY SUMMARY OF ACTIVITIES</T>
        <div className="f b"><span className="k">Month</span><span className="v" style={{ flex: "0 0 70mm" }}>{g.date.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span></div>
        <div className="b" style={{ fontSize: "9.5pt" }}>(include sketches, diagrams and graphs where necessary)</div>
        <div className="free grow">{mr && <>
          <div className="pre">{mr.summary}</div>
          {mr.challenges && <p className="pre"><b>Challenges:</b> {mr.challenges}</p>}
          {mr.lessons && <p className="pre"><b>Lessons learnt:</b> {mr.lessons}</p>}</>}
        </div>
        <div className="two b"><F k="Learner’s Signature">{mr && <Sig person={p} />}</F><F k="Date">{mr && fmt(mr.created_at)}</F></div>
        <div className="f b" style={{ marginTop: "6mm" }}><span className="k">SUPERVISING OFFICER’S COMMENTS</span><span className="v" /></div>
        <DL text={mr?.reviewer_comment} n={3} />
        <div className="two b"><F k="Name">{so?.full_name}</F><F k="Signature/Date">{so && <Sig person={so} when={mr.reviewed_at} />}</F></div>
      </Page>);
    pages.push(
      <Page key={`a${g.key}`} n={n++} cls="monthly">
        <h3 className="ac">FOR ADDITIONAL COMMENT BY INDUSTRY-BASED TRAINING SUPERVISOR</h3>
        <div className="free grow pre">{mr?.industry_comment}</div>
        <div className="two b"><F k="Name">{ic?.full_name}</F><F k="Signature/Date">{ic && <Sig person={ic} when={mr.industry_comment_at} />}</F></div>
      </Page>);
  });

  // ---------- End of industrial training evaluation (industry-based supervisor)
  pages.push(
    <Page key="eval" n={n++}>
      <T>END OF INDUSTRIAL TRAINING EVALUATION</T>
      <div className="row3 b"><F k="Period:  From">{s.start_date && fmt(s.start_date)}</F><F k="To">{s.end_date && fmt(s.end_date)}</F><F k="Year">{yrs}</F></div>
      <div style={{ height: "6mm" }} />
      <F k="Name of Learner:" style={B}>{p.full_name}</F>
      <F k="Department (In MIVA):" style={B}>{s.department}</F>
      <F k="Name of Establishment/Organization:" style={B}>{s.company_name}</F>
      <F k="Type of Business:" style={B}>{s.company_sector}</F>
      <h3 className="pr">PERFORMANCE RATING</h3>
      <table className="rate">
        <thead><tr><th />{RATING.map(([v, l]) => <th key={v}>{l}<br />{v} marks</th>)}</tr></thead>
        <tbody>{CRITERIA.map(([k, l], i) => (
          <tr key={k}><td className="cr">{i + 1}.&nbsp; {l}</td>{RATING.map(([v]) => <td key={v}><span className="bx">{ind && Number(ind[k]) === v ? "✓" : ""}</span></td>)}</tr>))}
        </tbody>
      </table>
      {ind && <div className="small b" style={{ textAlign: "right", margin: "2mm 6mm 0 0" }}>Total: {evalTotal(ind)} / 60</div>}
      <div className="f b" style={{ marginTop: "12mm" }}><span className="k">INDUSTRY – BASED SUPERVISOR’S COMMENT:</span><span className="v" /></div>
      <DL text={ind?.remarks} n={3} />
      <F k="Signature/Date:" style={{ ...B, width: "55%" }}>{ind && <Sig person={prof(ind.evaluator_id)} when={ind.updated_at || ind.created_at} />}</F>
    </Page>);

  // ---------- Scoring sheet
  pages.push(
    <Page key="score" n={n++}>
      <div className="off">FOR OFFICIAL USE BY MIVA OPEN UNIVERSITY</div>
      <T cls="sm">SCORING SHEET BY ASSESSMENT COMMITTEE</T>
      <table className="score"><tbody>
        {SCORE_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td><span className="v">{k === "report" && sc.reportScore === null ? "" : `${sc.marks[k]} / ${W[k]}`}</span></td></tr>)}
        <tr><td>Total Score</td><td><span className="v">{sc.final} / 100</span></td></tr>
        <tr><td>Grade</td><td><span className="v">{sc.grade}{sc.complete ? "" : " (provisional)"}</span></td></tr>
      </tbody></table>
      <div className="b" style={{ margin: "10mm 0 3mm" }}>Names and Signatures of Members of Assessment Committee</div>
      <div style={{ width: "72%" }}>{[0, 1, 2, 3, 4].map((i) => <F key={i} k="">{members[i]}</F>)}</div>
    </Page>);

  return <div className="lb" id="report">{pages}</div>;
}
