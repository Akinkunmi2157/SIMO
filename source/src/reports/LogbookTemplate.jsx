// =====================================================================
//  The printed logbook (A4).
//  miva = true:  the official MIVA Open University Field Practicum Log Book layout.
//  miva = false: a standard SIWES logbook for any other institution.
//  Pages that are filled in by hand at the end (evaluation, scoring) are printed blank.
// =====================================================================
import cfg from "../config";
import { DAY_NAMES, addDays, attendanceByMonth, covers, findPage, fmt, iso, monthName, today, weekDays, weekMonday, weekOf } from "../lib/logic";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CRITERIA = ["Attendance", "Punctuality", "Work Output", "Quality of Work", "Technical Knowledge of Job", "Attitude", "Discipline", "Co-operation", "Dependability", "Initiative & Earnestness"].map((l) => [l, l]);
const RATINGS = [[6, "Outstanding"], [5, "Satisfactory"], [3, "Poor"]];
const SCORE_ROWS = ["Attendance", "Log Book", "Assessment by Industry-Based Supervisor", "Assessment by Supervising Lecturer", "Student’s End of Training Report"].map((l) => [l, l]);

// A label followed by a dotted line with the filled-in value
const F = ({ k, children, style }) => <div className="f" style={style}><span className="k">{k}</span><span className="v">{children}</span></div>;
// Several dotted lines of free text
const DL = ({ text, n, children }) => <div className="dl pre" style={{ minHeight: `${n * 6.6}mm` }}>{text || ""}{children}</div>;
const T = ({ children, cls = "" }) => <h2 className={`t ${cls}`}>{children}</h2>;
const B = { fontWeight: 600 };
const Sig = ({ image, at }) => <span className="sig">{image && <img className="sg" src={image} alt="signature" />}{at && <> {fmt(iso(at), { day: "2-digit", month: "2-digit", year: "numeric" })}</>}</span>;

function Signed({ title, name, image, at, comment, lines = 2 }) {
  return <><div className="lbl b">{title}</div><DL text={comment} n={lines} />
    <div className="two b"><F k="Name">{name}</F><F k="Signature/Date"><Sig image={image} at={at} /></F></div></>;
}

function Sheet({ n, miva, cls = "", noFoot, children }) {
  return (
    <section className={`pg ${cls}`}>{children}
      {!noFoot && <div className="foot">{miva ? <img src={cfg.LOGO_FOOTER} alt="" /> : <span>SIWES Logbook</span>}<span>{n}</span></div>}</section>);
}

export default function LogbookTemplate({ b, miva, workDays }) {
  const s = b.student, p = b.profile;
  const now = iso(today()), upto = now < s.end_date ? now : s.end_date;
  const lastWeek = upto >= s.start_date ? weekOf(s, upto) : 0;
  const att = attendanceByMonth(b);
  const prods = (s.products || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const size = (x) => (s.company_size ? (s.company_size === x ? <b className="fv">{x}</b> : <s>{x}</s>) : x);
  const yrs = [...new Set([s.start_date, s.end_date].map((d) => d.slice(0, 4)))].join("/");
  const sent = (kind, start) => { const x = findPage(b.pages, kind, start); return x?.status === "sent" ? x : null; };

  // Group weeks by the calendar month of each week's ending
  const groups = [];
  for (let w = 1; w <= lastWeek; w++) {
    const ws = weekMonday(s, w), we = addDays(ws, workDays - 1), key = iso(we).slice(0, 8) + "01";
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) groups.push((g = { key, weeks: [] }));
    g.weeks.push({ w, ws, we });
  }
  // A month the student has already summarised is printed even if no week has ended in it yet
  if (miva) b.pages.filter((x) => x.kind === "month" && !groups.some((g) => g.key === x.period_start)).forEach((x) => groups.push({ key: x.period_start, weeks: [] }));
  groups.sort((x, y) => (x.key < y.key ? -1 : 1));

  let n = 0; // the cover is page 0 and carries no number
  const pages = [];

  // ---------- Cover
  pages.push(miva ? (
    <Sheet miva={miva} key="cover" n={n++} cls="cover" noFoot>
      <div className="cv-top"><div className="cv-inst">MIVA OPEN UNIVERSITY</div><img className="cv-logo" src={cfg.LOGO_COVER} alt="" /></div>
      <div className="cv-bot"><div className="cv-t1">{String(cfg.LOGBOOK_TITLE).toUpperCase()}</div><div className="cv-t2">{cfg.LOGBOOK_SUBTITLE}</div></div>
    </Sheet>) : (
    <Sheet miva={miva} key="cover" n={n++} cls="std-cover" noFoot>
      <div className="std-inst">{s.institution}</div><div><h1>SIWES LOGBOOK</h1><p>Students Industrial Work Experience Scheme</p></div>
      <div className="std-who"><F k="Name:">{p.full_name}</F><F k="Matric No:">{s.matric_no}</F><F k="Department:">{s.department}</F><F k="Place of Training:">{s.company_name}</F><F k="Period:">{fmt(s.start_date)} – {fmt(s.end_date)}</F></div>
    </Sheet>));

  // ---------- Student's particulars
  pages.push(
    <Sheet miva={miva} key="particulars" n={n++}>
      <div className="pp">{s.photo && <img src={s.photo} alt="Passport photograph" />}</div>
      <div className="pp-cap">Passport Photograph</div>
      <h3 className="sp">STUDENT’S PARTICULARS</h3>
      <div className="pt">
        {!miva && <F k="Institution:">{s.institution}</F>}<F k="Name:">{p.full_name}</F><F k="Matric No:">{s.matric_no}</F><F k="Department:">{s.department}</F>
        <div className="two"><F k="Course:">{s.course}</F><F k="Level:">{s.level}</F></div>
        <div className="two"><F k="Phone No:">{p.phone}</F><F k="E-mail:">{p.email}</F></div>
        <F k="Name of Organization/Establishment in Training:">{s.company_name}</F><F k="" />
        <F k="Name of Supervisor in the Organization/Establishment:">{b.industry?.full_name}</F><F k="" />
        <F k="Full Address of Organization/Establishment (Detailed Description):" />
        <DL text={s.company_address} n={2} />
        {!miva && <><F k="Period of Training:">{fmt(s.start_date)} – {fmt(s.end_date)}</F><F k="Name of School Supervisor:">{b.school?.full_name}</F></>}
      </div>
    </Sheet>);

  if (miva) {
  // ---------- How to use
  pages.push(
    <Sheet miva={miva} key="how" n={n++}>
      <T cls="sm">HOW TO USE THE TRAINING LOG BOOK</T>
      <ol className="how">
        <li>This book serves as a guide for students to maintain accurate records of their training experiences, detailing the departments and sections they have worked in along with the corresponding duration.</li>
        <li>Trainee learners are required to diligently document their weekly activities, providing clear descriptions accompanied by sketches and diagrams as needed.</li>
        <li>The submission of the log book to industry-based supervisors is a weekly obligation for learners, who must seek comments and obtain signatures.</li>
        <li>Regular assessments by the training coordinator will be conducted to verify the quality of training received, with comments recorded in the designated space at the end of this book.</li>
      </ol>
    </Sheet>);

  // ---------- SIWES I / SIWES II divider
  pages.push(<Sheet miva={miva} key="divider" n={n++} noFoot><div className="divider">{s.siwes_phase || "SIWES I"}</div></Sheet>);

  }

  // ---------- Attendance register + overall comment
  pages.push(
    <Sheet miva={miva} key="attendance" n={n++}>
      <T>ATTENDANCE REGISTER</T>
      <table className="att">
        <thead><tr><th className="mo" style={{ fontSize: "12pt" }}>Month</th><th>NUMBER OF WORKING DAYS PRESENT</th><th>NUMBER OF DAYS ABSENT</th><th>REASON(S) GIVEN</th></tr></thead>
        <tbody>{MONTHS.map((m, i) => (
          <tr key={m}><td className="mo">{m}</td><td className="c">{att[i]?.present ?? ""}</td><td className="c">{att[i]?.absent ?? ""}</td><td className="rs">{att[i]?.reasons.join("; ")}</td></tr>))}
        </tbody>
      </table>
      <T cls="oc">Overall Comment</T>
      <div className="lbl">By Industry Based Supervisor</div><DL n={4} />
      <div className="lbl">By {miva ? "University" : "Institution"} Based Supervisor</div><DL n={4} />
    </Sheet>);

  // ---------- Organization profile
  pages.push(
    <Sheet miva={miva} key="org" n={n++}>
      <T cls="oc">Organization Profile</T>
      <F k="Name of Establishment">{s.company_name}</F><F k="Location/Address">{s.company_address}</F>
      <div className="f"><span className="k">Size of Organization: {size("Large")}/{size("Medium")}/{size("Small")}</span></div>
      <div className="f"><span className="k">(Delete as necessary)</span></div>
      <div className="lbl" style={{ marginTop: "9mm" }}>PRODUCTS/JOBS UNDERTAKEN</div>
      {[0, 1, 2, 3, 4, 5].map((i) => <F key={i} k={`${i + 1}.`}>{prods[i]}</F>)}
      {prods.length > 6 && <F k="">{prods.slice(6).join("; ")}</F>}
    </Sheet>);

  // ---------- Organization structure
  pages.push(
    <Sheet miva={miva} key="structure" n={n++}>
      <h3 className="os">Description of Organization Structure (With Chart)</h3>
      <div className="free pre">{s.org_structure}</div>
      {s.org_chart && <div className="chart"><img src={s.org_chart} alt="Organization chart" /></div>}
    </Sheet>);

  // ---------- Each month: weekly records, then (MIVA) the monthly summary pages
  groups.forEach((g) => {
    g.weeks.forEach(({ w, ws, we }) => {
      const wk = sent("week", iso(ws)), notes = findPage(b.pages, "week", iso(ws));
      const dates = weekDays(ws, b.logs, workDays).map((i) => [DAY_NAMES[i], iso(addDays(ws, i))]);
      const dayPages = dates.filter(([, d]) => !(wk && covers(wk, d))).map(([, d]) => sent("day", d)).filter(Boolean);
      // Signed daily: the week carries each supervisor's comments, and each day shows its own signatures
      const comments = (k) => [wk?.[k], ...dayPages.filter((x) => x[k]).map((x) => `${fmt(x.period_start, { weekday: "short" })}: ${x[k]}`)].filter(Boolean).join("\n");
      const daily = !wk && dayPages.length > 0;
      pages.push(
        <Sheet miva={miva} key={`w${w}`} n={n++} cls="weekly">
          <T>{miva ? "WEEKLY RECORD OF ACTIVITIES" : `WEEK ${w}`}</T>
          <div className="f we"><span className="k b">WEEK ENDING:</span><span className="v" style={{ flex: "0 0 62mm" }}>{fmt(iso(we), { day: "numeric", month: "long", year: "numeric" })}</span></div>
          <table className="wk">
            <thead><tr><th style={{ width: "25%" }}>DAY/DATE</th><th>DESCRIPTION OF WORK DONE</th></tr></thead>
            <tbody>{dates.map(([dn, d]) => {
              const l = b.logs.find((x) => x.entry_date === d), inWeek = wk && covers(wk, d), dp = !inWeek && sent("day", d), inPeriod = d >= s.start_date && d <= s.end_date;
              return (
                <tr key={dn}>
                  <td className="day"><b>{dn}</b>{inPeriod && <div className="dd">{fmt(d, { day: "2-digit", month: "2-digit", year: "numeric" })}</div>}</td>
                  <td className="desc"><span className="pre">{l && (l.absent ? <><b>ABSENT</b> — {l.activities}</> : l.activities)}</span>
                    {dp && (dp.industry_signed_at || dp.school_signed_at) && <div className="daysig">{dp.industry_signed_at && <span>Industry: <Sig image={dp.industry_signature} at={dp.industry_signed_at} /></span>}{dp.school_signed_at && <span>School: <Sig image={dp.school_signature} at={dp.school_signed_at} /></span>}</div>}
                    {wk && l && !inWeek && !(dp && (dp.industry_signed_at || dp.school_signed_at)) && <div className="daysig">Written after this week was signed. Not signed yet.</div>}</td>
                </tr>);
            })}</tbody>
          </table>
          <div className="lbl b">General Description of work/achievement during week:</div>
          <DL text={notes?.summary} n={2} />
          <F k="Dept/Section" style={B}>{notes?.dept_section}</F>
          <F k="Project/Job for the week" style={B}>{notes?.project}</F>
          <div className="two b"><F k={miva ? "Learner’s Signature" : "Student’s Signature"}><Sig image={(wk || dayPages[0])?.student_signature} /></F><F k="Date">{(wk || dayPages[dayPages.length - 1])?.sent_at && fmt(iso((wk || dayPages[dayPages.length - 1]).sent_at))}</F></div>
          {daily && <p className="signed-daily">Signed daily: see the signatures beside each day.</p>}
          <Signed title="INDUSTRY – BASED SUPERVISOR’S COMMENT" name={wk?.industry_name || dayPages.find((x) => x.industry_name)?.industry_name} image={wk?.industry_signature} at={wk?.industry_signed_at} comment={comments("industry_comment")} />
          <Signed title={miva ? "UNIVERSITY – BASED SUPERVISOR’S COMMENT" : "INSTITUTION – BASED SUPERVISOR’S COMMENT"} name={wk?.school_name || dayPages.find((x) => x.school_name)?.school_name} image={wk?.school_signature} at={wk?.school_signed_at} comment={comments("school_comment")} lines={1} />
        </Sheet>);
    });
    if (!miva) return;
    const mp = findPage(b.pages, "month", g.key), m = mp?.status === "sent" ? mp : null;
    pages.push(
      <Sheet miva={miva} key={`m${g.key}`} n={n++} cls="monthly">
        <T>MONTHLY SUMMARY OF ACTIVITIES</T>
        <div className="f b"><span className="k">Month</span><span className="v" style={{ flex: "0 0 70mm" }}>{monthName(g.key)}</span></div>
        <div className="b" style={{ fontSize: "9.5pt" }}>(include sketches, diagrams and graphs where necessary)</div>
        <div className="free grow pre">{mp?.summary}</div>
        <div className="two b"><F k="Learner’s Signature"><Sig image={m?.student_signature} /></F><F k="Date">{m && fmt(iso(m.sent_at))}</F></div>
        <Signed title="SUPERVISING OFFICER’S COMMENTS" name={m?.school_name} image={m?.school_signature} at={m?.school_signed_at} comment={m?.school_comment} lines={3} />
      </Sheet>);
    pages.push(
      <Sheet miva={miva} key={`a${g.key}`} n={n++} cls="monthly">
        <h3 className="ac">FOR ADDITIONAL COMMENT BY INDUSTRY-BASED TRAINING SUPERVISOR</h3>
        <div className="free grow pre">{m?.industry_comment}</div>
        <div className="two b"><F k="Name">{m?.industry_name}</F><F k="Signature/Date"><Sig image={m?.industry_signature} at={m?.industry_signed_at} /></F></div>
      </Sheet>);
  });

  if (miva) {
  // ---------- End of industrial training evaluation (industry-based supervisor)
  pages.push(
    <Sheet miva={miva} key="eval" n={n++}>
      <T>END OF INDUSTRIAL TRAINING EVALUATION</T>
      <div className="row3 b"><F k="Period:  From">{s.start_date && fmt(s.start_date)}</F><F k="To">{s.end_date && fmt(s.end_date)}</F><F k="Year">{yrs}</F></div>
      <div style={{ height: "6mm" }} />
      <F k="Name of Learner:" style={B}>{p.full_name}</F>
      <F k="Department (In MIVA):" style={B}>{s.department}</F>
      <F k="Name of Establishment/Organization:" style={B}>{s.company_name}</F>
      <F k="Type of Business:" style={B}>{s.company_sector}</F>
      <h3 className="pr">PERFORMANCE RATING</h3>
      <table className="rate">
        <thead><tr><th />{RATINGS.map(([v, l]) => <th key={v}>{l}<br />{v} marks</th>)}</tr></thead>
        <tbody>{CRITERIA.map(([k, l], i) => (
          <tr key={k}><td className="cr">{i + 1}.&nbsp; {l}</td>{RATINGS.map(([v]) => <td key={v}><span className="bx"></span></td>)}</tr>))}
        </tbody>
      </table>
      <div className="f b" style={{ marginTop: "12mm" }}><span className="k">INDUSTRY – BASED SUPERVISOR’S COMMENT:</span><span className="v" /></div>
      <DL n={3} />
      <F k="Signature/Date:" style={{ ...B, width: "55%" }} />
    </Sheet>);

  // ---------- Scoring sheet
  pages.push(
    <Sheet miva={miva} key="score" n={n++}>
      <div className="off">FOR OFFICIAL USE BY MIVA OPEN UNIVERSITY</div>
      <T cls="sm">SCORING SHEET BY ASSESSMENT COMMITTEE</T>
      <table className="score"><tbody>
        {SCORE_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td><span className="v" /></td></tr>)}
        <tr><td>Total Score</td><td><span className="v" /></td></tr>
        <tr><td>Grade</td><td><span className="v" /></td></tr>
      </tbody></table>
      <div className="b" style={{ margin: "10mm 0 3mm" }}>Names and Signatures of Members of Assessment Committee</div>
      <div style={{ width: "72%" }}>{[0, 1, 2, 3, 4].map((i) => <F key={i} k=""></F>)}</div>
    </Sheet>);

  }

  return <div className={`lb ${miva ? "" : "std"}`} id="report">{pages}</div>;
}
