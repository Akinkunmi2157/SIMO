// Shared helpers: dates, logbook pages, attendance and images. No React here.
// ------------------------------------------------------------ dates
export const D = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00") : null);
export const iso = (d) => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => { const t = new Date(); t.setHours(12, 0, 0, 0); return t; };
export const fmt = (s, opt = { day: "numeric", month: "short", year: "numeric" }) => (s ? D(s).toLocaleDateString("en-GB", opt) : "—");
export const fmtDay = (s) => fmt(s, { weekday: "short", day: "numeric", month: "short" });
export const initials = (n = "") => n.replace(/^(Dr|Engr|Prof|Mr|Mrs|Ms|Arc|Barr)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export const ROLE = { student: "Student", industry_supervisor: "Industry-based supervisor", school_supervisor: "School supervisor", admin: "Administrator" };

// ------------------------------------------------------------ periods
// Weeks are real calendar weeks (Monday–Sunday). Week 1 is the week the training starts in.
export const mondayOf = (d) => { const x = D(typeof d === "string" ? d : iso(d)); return addDays(x, -((x.getDay() + 6) % 7)); };
export const weekMonday = (s, n) => addDays(mondayOf(s.start_date), (n - 1) * 7);
export const monthName = (dateStr) => D(dateStr).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const weekOf = (s, date) => Math.floor(Math.round((D(date) - mondayOf(s.start_date)) / 864e5) / 7) + 1;


// ------------------------------------------------------------ logbook pages
export const monthStart = (d) => iso(d).slice(0, 8) + "01";
export const pageTitle = (p, student) => (p.kind === "day" ? fmtDay(p.period_start) : p.kind === "month" ? `${monthName(p.period_start)} summary`
  : student?.start_date ? `Week ${weekOf(student, p.period_start)}` : `Week of ${fmt(p.period_start)}`);
export const fullySigned = (p) => Boolean(p?.industry_signed_at && p?.school_signed_at);
export const findPage = (pages, kind, start) => pages.find((p) => p.kind === kind && p.period_start === start);
// The page that currently gives supervisors access to this day, if any
export const sentPageFor = (pages, day) => pages.find((p) => p.status === "sent" && covers(p, day));
// A sent week covers only the days that were written when it was sent. Days written later are sent one by one
export const covers = (p, day) => (p.kind === "day" ? p.period_start === day : p.kind === "week" && (p.days ? p.days.includes(day) : p.period_start <= day && day <= p.period_end));
export const isMiva = (student) => /miva/i.test(student?.institution || "");
// s: the page's student. One person can be the industry supervisor of one student and the school supervisor of another
export const needsMySignature = (p, s, myId) => p.status === "sent" && ((s?.industry_supervisor_id === myId && !p.industry_signed_at) || (s?.school_supervisor_id === myId && !p.school_signed_at));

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
