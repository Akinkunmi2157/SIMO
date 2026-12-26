// =====================================================================
//  Field rules per form section. Shared by the setup wizard, the
//  Placement & Bio-data page, My Profile, the logbook, reports and reviews,
//  so the same standard applies everywhere.
//  Each function takes the form values and returns { field: "message" }.
// =====================================================================
import * as V from "./validate";
import INSTITUTIONS from "./institutions";

const KNOWN = new Set(INSTITUTIONS.map((i) => i[0]));
const blank = (x) => !String(x || "").trim();

export const personal = (v, role) => V.check({
  full_name: () => V.personName(v.full_name),
  phone: () => V.phoneNG(v.phone),
  ...(role !== "student" ? { job_title: () => V.text(v.job_title, { label: role === "school_supervisor" ? "Rank / title" : "Position / job title", minChars: 3 }) } : {}),
});

export const academic = (v) => V.check({
  institution: () => V.institution(v.institution, KNOWN),
  faculty: () => V.orgName(v.faculty, "Faculty / school", false),
  department: () => V.orgName(v.department, "Department"),
  course: () => V.orgName(v.course, "Course of study", false),
  matric_no: () => V.matric(v.matric_no),
});

export const placement = (v) => ({
  ...V.check({
    company_name: () => V.orgName(v.company_name, "Organization name"),
    company_sector: () => V.orgName(v.company_sector, "Type of business", false),
    company_address: () => V.address(v.company_address, false),
  }),
  ...V.trainingDates(v.start_date, v.end_date),
});

export const organization = (v) => V.check({
  products: () => V.lines(v.products, { label: "Products / jobs" }),
  org_structure: () => blank(v.org_structure) ? "" : V.text(v.org_structure, { label: "Organization structure", minWords: 15, minChars: 80, sentence: true }),
});

export const supervisorOrg = (v, role) => V.check(role === "school_supervisor"
  ? { institution: () => V.institution(v.institution, KNOWN), organisation: () => V.orgName(v.organisation, "Faculty / department") }
  : { organisation: () => V.orgName(v.organisation, "Company / organization name") });

// ---------- logbook, reports, reviews ----------
export const logEntry = (v) => v.absent
  ? V.check({ activities: () => V.text(v.activities, { label: "Reason for absence", minWords: 3, minChars: 12, sentence: true }) })
  : V.check({
    activities: () => V.text(v.activities, { label: "Activities", minWords: 8, minChars: 40, sentence: true }),
    skills: () => blank(v.skills) ? "" : V.text(v.skills, { label: "Skills / tools" }),
    hours: () => { const n = Number(v.hours); return blank(v.hours) ? "" : (!(n >= 1 && n <= 16) ? "Hours must be between 1 and 16." : ""); },
  });

export const report = (v) => V.check({
  ...(v.type === "weekly" ? {
    dept_section: () => V.orgName(v.dept_section, "Department / section"),
    project: () => V.text(v.project, { label: "Job / project", minChars: 3 }),
  } : {}),
  summary: () => V.text(v.summary, { label: "Summary", minWords: v.type === "monthly" ? 50 : 25, minChars: v.type === "monthly" ? 250 : 120, sentence: true }),
  challenges: () => blank(v.challenges) ? "" : V.text(v.challenges, { label: "Challenges", minWords: 4, sentence: true }),
  lessons: () => blank(v.lessons) ? "" : V.text(v.lessons, { label: "Lessons learnt", minWords: 4, sentence: true }),
});

// A review comment: required (4+ words) when rejecting / asking for revision, optional otherwise
export const reviewComment = (text, act) => {
  const needs = act === "rejected" || act === "needs_revision" || act === "comment" || act === "industry_comment";
  if (!needs && blank(text)) return "";
  return V.text(text, { label: "Comment", minWords: needs ? 4 : 2, minChars: 12, sentence: true });
};

export const message = (text) => V.chatMessage(text);

export const evaluation = (v) => V.check({
  remarks: () => V.text(v.remarks, { label: "Remarks", minWords: 10, minChars: 50, sentence: true }),
  overall_comment: () => blank(v.overall_comment) ? "" : V.text(v.overall_comment, { label: "Overall comment", minWords: 5, sentence: true }),
});

export const committee = (text) => {
  const ls = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  for (const l of ls) { const e = V.personName(l, `"${l}"`); if (e) return `Committee members: ${e}`; }
  return "";
};

export { V };
