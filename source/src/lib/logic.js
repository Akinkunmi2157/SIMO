// =====================================================================
//  Shared helpers: dates, progress statistics, scoring, file helpers.
//  Pure functions — no React here, so they are easy to test and reuse.
// =====================================================================
import cfg from "../config";

export const W = cfg.WEIGHTS;

// ------------------------------------------------------------ dates
export const D = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00") : null);
export const iso = (d) => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => { const t = new Date(); t.setHours(12, 0, 0, 0); return t; };
export const fmt = (s, opt = { day: "numeric", month: "short", year: "numeric" }) => (s ? D(s).toLocaleDateString("en-GB", opt) : "—");
export const fmtDay = (s) => fmt(s, { weekday: "short", day: "numeric", month: "short" });
export const fmtTime = (s) => (s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
export const weekdays = (a, b) => { let n = 0; for (let d = new Date(a); d <= b; d = addDays(d, 1)) if (d.getDay() % 6 !== 0) n++; return n; };
export const initials = (n = "") => n.replace(/^(Dr|Engr|Prof|Mr|Mrs|Ms|Arc|Barr)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
export const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const r1 = (x) => Math.round(x * 10) / 10;

// ------------------------------------------------------------ labels
export const ROLE = { student: "Student", industry_supervisor: "Industry Supervisor", school_supervisor: "Institution Supervisor", admin: "SIWES Coordinator (Admin)" };
export const STATUS = { approved: "Approved", pending: "Pending", rejected: "Rejected", submitted: "Awaiting review", needs_revision: "Needs revision" };

// ------------------------------------------------------------ periods
// Weeks are real calendar weeks (Monday–Sunday). Week 1 is the week the training starts in.
export const mondayOf = (d) => { const x = D(typeof d === "string" ? d : iso(d)); return addDays(x, -((x.getDay() + 6) % 7)); };
export const weekMonday = (s, n) => addDays(mondayOf(s.start_date), (n - 1) * 7);
// The dates a week covers, trimmed to the training period
export const weekRange = (s, n) => {
  const a = weekMonday(s, n), z = addDays(a, 6);
  const lo = iso(a) < s.start_date ? s.start_date : iso(a), hi = s.end_date && iso(z) > s.end_date ? s.end_date : iso(z);
  return [lo, hi];
};
// Monthly summaries follow calendar months (Month 1 = the month training starts)
export const monthRange = (s, n) => {
  const st0 = D(s.start_date), en = D(s.end_date);
  const ms = new Date(st0.getFullYear(), st0.getMonth() + n - 1, 1, 12), me = new Date(ms.getFullYear(), ms.getMonth() + 1, 0, 12);
  return [iso(ms < st0 ? st0 : ms), iso(en && me > en ? en : me)];
};
export const monthName = (dateStr) => D(dateStr).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const monthsBetween = (a, z) => (z.getFullYear() - a.getFullYear()) * 12 + z.getMonth() - a.getMonth() + 1;
export const periodLabel = (r) => (r.type === "weekly" ? `Week ${r.period_no}` : monthName(r.period_start));
export const weekOf = (s, date) => Math.floor(Math.round((D(date) - mondayOf(s.start_date)) / 864e5) / 7) + 1;

export function groupByWeek(logs) {
  const g = {};
  logs.forEach((l) => (g[l.week_no] = g[l.week_no] || []).push(l));
  return Object.keys(g).map(Number).sort((a, b) => b - a).map((w) => [w, g[w].sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1))]);
}

// ------------------------------------------------------------ progress
export function stats(b) {
  const s = b.student, start = D(s.start_date), end = D(s.end_date);
  const st = { configured: !!(start && end), totalWeeks: 0, weekNow: 0, expected: 0, totalDays: 0, timePct: 0 };
  if (st.configured) {
    const upto = today() < end ? today() : end;
    st.totalDays = weekdays(start, end);
    st.expected = upto >= start ? weekdays(start, upto) : 0;
    st.totalWeeks = weekOf(s, iso(end));
    st.weekNow = upto >= start ? Math.min(st.totalWeeks, weekOf(s, iso(upto))) : 0;
    st.timePct = pct((upto - start) / 864e5 + 1, (end - start) / 864e5 + 1);
  }
  st.logged = b.logs.length;
  st.present = b.logs.filter((l) => !l.absent).length;
  st.absent = b.logs.filter((l) => l.absent).length;
  st.approvedPresent = b.logs.filter((l) => !l.absent && l.status === "approved").length;
  st.approved = b.logs.filter((l) => l.status === "approved").length;
  st.pending = b.logs.filter((l) => l.status === "pending").length;
  st.rejected = b.logs.filter((l) => l.status === "rejected").length;
  st.hours = b.logs.reduce((a, l) => a + Number(l.hours || 0), 0);
  st.attendance = pct(st.present, st.expected);
  st.weekly = b.reports.filter((r) => r.type === "weekly");
  st.monthly = b.reports.filter((r) => r.type === "monthly");
  st.repPending = b.reports.filter((r) => r.status === "submitted").length;
  return st;
}

// ------------------------------------------------------------ evaluation & scoring
// End of Industrial Training Evaluation — the 10 items of the logbook
export const CRITERIA = [["attendance", "Attendance"], ["punctuality", "Punctuality"], ["work_output", "Work Output"], ["quality_of_work", "Quality of Work"],
  ["technical_knowledge", "Technical Knowledge of Job"], ["attitude", "Attitude"], ["discipline", "Discipline"], ["cooperation", "Co-operation"],
  ["dependability", "Dependability"], ["initiative", "Initiative & Earnestness"]];
export const RATING = [[6, "Outstanding"], [5, "Satisfactory"], [3, "Poor"]];
export const ratingWord = (v) => (RATING.find(([x]) => x === Number(v)) || [0, "—"])[1];
export const evalTotal = (e) => (e ? CRITERIA.reduce((a, [k]) => a + Number(e[k] || 0), 0) : null);
export const evalPct = (e) => (e ? Math.round((evalTotal(e) / 60) * 100) : null);
export const gradeOf = (x) => (x >= 70 ? "A" : x >= 60 ? "B" : x >= 50 ? "C" : x >= 45 ? "D" : x >= 40 ? "E" : "F");
export const gradeWord = { A: "Excellent", B: "Very good", C: "Good", D: "Fair", E: "Pass", F: "Fail" };
export const SCORE_ROWS = [["attendance", "Attendance"], ["logbook", "Log Book"], ["industry", "Assessment by Industry-Based Supervisor"],
  ["lecturer", "Assessment by Supervising Lecturer"], ["report", "Student's End of Training Report"]];

// Scoring sheet by the Assessment Committee (marks per component, total 100)
export function score(b, st = stats(b)) {
  const indE = b.evals.find((e) => e.evaluator_role === "industry_supervisor");
  const schE = b.evals.find((e) => e.evaluator_role === "school_supervisor");
  const ind = evalPct(indE), sch = evalPct(schE);
  const rs = b.assessment ? b.assessment.report_score : null;
  const reportScore = rs != null && rs !== "" ? Number(rs) : null;
  const attPct = pct(st.present, st.expected);
  const logDays = pct(st.approvedPresent, st.expected);
  const reps = b.reports.length ? pct(b.reports.filter((r) => r.status === "approved").length, b.reports.length) : 0;
  const logPct = Math.round(logDays * 0.8 + reps * 0.2);
  const marks = {
    attendance: r1((W.attendance * attPct) / 100),
    logbook: r1((W.logbook * logPct) / 100),
    industry: r1((W.industry * (ind ?? 0)) / 100),
    lecturer: r1((W.lecturer * (sch ?? 0)) / 100),
    report: r1((W.report * (reportScore ?? 0)) / 100),
  };
  const final = Math.round(Object.values(marks).reduce((a, x) => a + x, 0));
  return { ind, sch, attPct, logPct, logDays, reps, reportScore, marks, final, grade: gradeOf(final),
    complete: ind !== null && sch !== null && reportScore !== null };
}

// Attendance per calendar month (working days Mon–Fri within the training period, up to today)
export function attendanceByMonth(b) {
  const s = b.student, out = {};
  if (!s.start_date || !s.end_date) return out;
  const blank = () => ({ present: 0, absent: 0, reasons: [], missing: 0 });
  const a = D(s.start_date), z = D(s.end_date) < today() ? D(s.end_date) : today();
  for (let d = new Date(a); d <= z; d = addDays(d, 1)) {
    if (d.getDay() % 6 === 0) continue;
    const m = d.getMonth(), k = iso(d), o = (out[m] = out[m] || blank());
    const l = b.logs.find((x) => x.entry_date === k);
    if (l && !l.absent) o.present++;
    else if (l && l.absent) { o.absent++; o.reasons.push(`${fmt(k, { day: "numeric", month: "short" })}: ${l.activities}`); }
    else { o.absent++; o.missing++; }
  }
  // Saturdays logged as present also count
  b.logs.filter((l) => !l.absent && D(l.entry_date).getDay() === 6).forEach((l) => { const m = D(l.entry_date).getMonth(); (out[m] = out[m] || blank()).present++; });
  Object.values(out).forEach((o) => { if (o.missing) o.reasons.push(`${o.missing} working day${o.missing > 1 ? "s" : ""} not recorded in logbook`); });
  return out;
}

// ------------------------------------------------------------ files
export function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function exportLogCSV(b) {
  const head = ["Week", "Date", "Day", "Attendance", "Activities / reason", "Skills", "Tools", "Hours", "Status", "Supervisor comment"];
  const lines = b.logs.slice().sort((a, z) => (a.entry_date > z.entry_date ? 1 : -1)).map((l) =>
    [l.week_no, l.entry_date, D(l.entry_date).toLocaleDateString("en-GB", { weekday: "long" }), l.absent ? "Absent" : "Present", l.activities, l.skills, l.tools, l.hours, STATUS[l.status], l.supervisor_comment].map(csvCell).join(","));
  download(`logbook-${(b.student.matric_no || b.profile.full_name).replace(/[^\w]+/g, "_")}.csv`, [head.map(csvCell).join(","), ...lines].join("\n"), "text/csv");
}

// Read an image file, shrink it, return a data URL (stored with the record)
export function readImage(file, maxW, type = "image/jpeg") {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error("Please choose an image file"));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maxW / img.width), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(type, 0.85));
      };
      img.onerror = () => reject(new Error("Could not read that image"));
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

// ---------- working week (Mon–Fri or Mon–Sat) used by the logbook templates
export const DAY_NAMES = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
// Default: Mon–Sat if the student ever logged a Saturday, otherwise Mon–Fri
export const defaultWorkDays = (b) => (b.logs.some((l) => D(l.entry_date).getDay() === 6) ? 6 : 5);
// The day offsets (0 = Monday) to print for a week: the working days, plus any
// other day the student actually logged, so no entry is ever left out
export function weekDays(weekStart, logs, workDays) {
  const set = new Set([...Array(workDays).keys()]);
  for (let i = workDays; i < 7; i++) if (logs.some((l) => l.entry_date === iso(addDays(weekStart, i)))) set.add(i);
  return [...set].sort((a, z) => a - z);
}
