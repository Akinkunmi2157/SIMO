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

export { V };
