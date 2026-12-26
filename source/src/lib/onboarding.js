// What each role must fill in before they can use SIMO (the account setup wizard)
export const STUDENT_REQUIRED = [
  ["full_name", "Full name"], ["phone", "Phone number"], ["institution", "Institution"], ["department", "Department"],
  ["matric_no", "Matric number"], ["company_name", "Organization / establishment"], ["start_date", "Training start date"], ["end_date", "Training end date"],
];
export const SUPERVISOR_REQUIRED = {
  industry_supervisor: [["full_name", "Full name"], ["phone", "Phone number"], ["job_title", "Position / job title"], ["organisation", "Company / organization"]],
  school_supervisor: [["full_name", "Full name"], ["phone", "Phone number"], ["job_title", "Rank / title"], ["institution", "Institution"], ["organisation", "Faculty / department"]],
};

const filled = (v) => v !== null && v !== undefined && String(v).trim() !== "";

// Returns the list of missing [field, label] pairs; an empty list means setup is complete
export function missingSetup(me, student) {
  if (!me || me.role === "admin") return [];
  if (me.role === "student") {
    const merged = { ...(student || {}), full_name: me.full_name, phone: me.phone };
    return STUDENT_REQUIRED.filter(([k]) => !filled(merged[k]));
  }
  return (SUPERVISOR_REQUIRED[me.role] || []).filter(([k]) => !filled(me[k]));
}
