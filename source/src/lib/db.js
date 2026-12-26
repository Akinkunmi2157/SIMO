// =====================================================================
//  Data layer. Two interchangeable back-ends with the same API:
//    - SupabaseDB : real auth + PostgreSQL (when config has URL + key)
//    - LocalDB    : demo mode, everything in localStorage, seeded data
//  API:  auth: signUp, signIn, signOut, session
//        data: list(table, match, order), get(table, id), insert, update, remove, upsert
//        rpc(fn, args)          — call a database function (invitations)
//        subscribe(table, cb)   — live changes: cb({ eventType, new, old }); returns unsubscribe
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import cfg from "../config";

const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2));

// ------------------------------------------------------------ Supabase
function SupabaseDB() {
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    mode: "supabase",
    async signUp({ email, password, full_name, role }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name, role }, emailRedirectTo: window.location.origin } });
      if (error) throw new Error(error.message);
      return { needsConfirm: !data.session };
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
    },
    async signOut() { await sb.auth.signOut(); },
    // Sends an email with a link back to this site, where the user sets a new password
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) throw new Error(error.message);
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw new Error(error.message);
    },
    // Notifies the app about sign-in / sign-out / password-recovery events
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => cb(event));
      return () => data.subscription.unsubscribe();
    },
    async session() {
      const { data } = await sb.auth.getSession();
      const u = data.session && data.session.user;
      if (!u) return null;
      const p = chk(await sb.from("profiles").select("*").eq("id", u.id).maybeSingle());
      return p;
    },
    async list(table, match = {}, order) {
      let q = sb.from(table).select("*");
      for (const [k, v] of Object.entries(match)) q = v === null ? q.is(k, null) : q.eq(k, v);
      if (order) q = q.order(order.col, { ascending: !order.desc });
      return chk(await q);
    },
    async get(table, id) { return chk(await sb.from(table).select("*").eq("id", id).maybeSingle()); },
    async insert(table, row) { return chk(await sb.from(table).insert(row).select().single()); },
    async update(table, id, patch) { return chk(await sb.from(table).update(patch).eq("id", id).select().single()); },
    async remove(table, id) { chk(await sb.from(table).delete().eq("id", id)); },
    async upsert(table, row, key) { return chk(await sb.from(table).upsert(row, { onConflict: key }).select().single()); },
    async rpc(fn, args) { return chk(await sb.rpc(fn, args)); },
    // Live updates through Supabase Realtime (Row Level Security still applies)
    subscribe(table, cb) {
      const ch = sb.channel(`live-${table}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, (p) => cb({ eventType: p.eventType, new: p.new, old: p.old }))
        .subscribe();
      return () => { sb.removeChannel(ch); };
    },
  };
}

// ------------------------------------------------------------ Local demo
function LocalDB() {
  const KEY = "siwes_react_demo_v2";
  const SKEY = "siwes_demo_session"; // per browser tab, so two tabs can be two different people
  let mem = null;
  const ss = {
    get: () => { try { return sessionStorage.getItem(SKEY); } catch { return null; } },
    set: (v) => { try { v ? sessionStorage.setItem(SKEY, v) : sessionStorage.removeItem(SKEY); } catch { /* unavailable */ } },
  };
  // live-update listeners: { table: Set(cb) }
  const subs = {};
  const emit = (table, eventType, row, old) => (subs[table] || []).forEach((cb) => { try { cb({ eventType, new: row, old }); } catch (e) { console.error(e); } });
  // Another tab changed the data: reload it and report what changed in the watched tables
  if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
    if (e.key !== KEY || !mem) return;
    const before = mem; mem = null; load();
    for (const t of Object.keys(subs)) {
      const old = new Map((before[t] || []).map((r) => [r.id, r]));
      for (const r of mem[t] || []) {
        const o = old.get(r.id);
        if (!o) emit(t, "INSERT", r, null);
        else if (JSON.stringify(o) !== JSON.stringify(r)) emit(t, "UPDATE", r, o);
        old.delete(r.id);
      }
      for (const o of old.values()) emit(t, "DELETE", null, o);
    }
  });
  const load = () => {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { mem = null; }
    if (!mem) { mem = seed(); save(); }
    return mem;
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* storage unavailable: keep in memory */ } };
  const tbl = (t) => { const d = load(); d[t] = d[t] || []; return d[t]; };
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 30));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  return {
    mode: "demo",
    reset() { mem = seed(); save(); ss.set(null); },
    async signUp({ email, password, full_name, role }) {
      const d = load();
      email = email.trim().toLowerCase();
      if (d.users.some((u) => u.email === email)) throw new Error("An account with this email already exists");
      if (!["student", "industry_supervisor", "school_supervisor"].includes(role)) role = "student";
      const id = uid();
      d.users.push({ id, email, password });
      tbl("profiles").push({ id, full_name, email, role, phone: "", organisation: "", job_title: "", institution: "", signature: "", created_at: new Date().toISOString() });
      if (role === "student") tbl("students").push(blankStudent(id));
      save(); ss.set(id);
      return delay({ needsConfirm: false });
    },
    async signIn(email, password) {
      const d = load();
      const u = d.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
      if (!u) throw new Error("Invalid email or password");
      ss.set(u.id); return delay();
    },
    async signOut() { ss.set(null); },
    async resetPassword() { throw new Error("Password reset emails work once Supabase is connected. In demo mode every password is demo1234."); },
    async updatePassword(password) {
      const d = load(); const u = d.users.find((x) => x.id === ss.get());
      if (u) { u.password = password; save(); }
      return delay();
    },
    onAuth() { return () => {}; },
    async session() {
      load(); const id = ss.get();
      return delay(id ? clone(tbl("profiles").find((p) => p.id === id) || null) : null);
    },
    async list(table, match = {}, order) {
      let rows = tbl(table).filter((r) => Object.entries(match).every(([k, v]) => (r[k] ?? null) === v));
      if (order) rows = rows.slice().sort((a, b) => (a[order.col] > b[order.col] ? 1 : a[order.col] < b[order.col] ? -1 : 0) * (order.desc ? -1 : 1));
      return delay(clone(rows));
    },
    async get(table, id) { return delay(clone(tbl(table).find((r) => r.id === id) || null)); },
    async insert(table, row) {
      const t = tbl(table);
      const uniq = { log_entries: ["student_id", "entry_date"], reports: ["student_id", "type", "period_no"], evaluations: ["student_id", "evaluator_role"] }[table];
      if (uniq && t.some((r) => uniq.every((k) => r[k] === row[k]))) throw new Error("A record for this period already exists");
      const r = { id: row.id || uid(), created_at: new Date().toISOString(), ...row };
      t.push(r); save(); emit(table, "INSERT", clone(r), null); return delay(clone(r));
    },
    async update(table, id, patch) {
      const r = tbl(table).find((x) => x.id === id);
      if (!r) throw new Error("Record not found");
      const old = clone(r); Object.assign(r, patch); save(); emit(table, "UPDATE", clone(r), old); return delay(clone(r));
    },
    async remove(table, id) {
      const d = load(); const old = tbl(table).find((r) => r.id === id);
      d[table] = tbl(table).filter((r) => r.id !== id); save(); if (old) emit(table, "DELETE", null, clone(old)); return delay();
    },
    async upsert(table, row, key) {
      const keys = key.split(",").map((k) => k.trim());
      const t = tbl(table); let r = t.find((x) => keys.every((k) => x[k] === row[k]));
      const ev = r ? "UPDATE" : "INSERT";
      if (r) Object.assign(r, row); else { r = { id: uid(), ...row }; t.push(r); }
      save(); emit(table, ev, clone(r), null); return delay(clone(r));
    },
    // Same behaviour as the database functions in supabase/migration-004-invites-chat.sql
    async rpc(fn, args) {
      const d = load(), me = ss.get();
      const inv = tbl("invitations").find((i) => i.code === String(args.code || "").trim());
      if (fn === "invitation_preview") {
        if (!inv) return delay(null);
        const st = tbl("students").find((x) => x.id === inv.student_id) || {}, p = tbl("profiles").find((x) => x.id === inv.student_id) || {};
        return delay({ student_name: p.full_name, institution: st.institution || "", company_name: st.company_name || "", role: inv.role, status: inv.status });
      }
      if (fn === "accept_invitation") {
        if (!me) throw new Error("Sign in first to accept the invitation.");
        if (!inv || inv.status === "cancelled") throw new Error("This invitation link is not valid any more. Ask the student to send a new one.");
        if (inv.status === "accepted" && inv.accepted_by !== me) throw new Error("This invitation has already been used by someone else.");
        const p = tbl("profiles").find((x) => x.id === me);
        if (p.role !== inv.role) { const k = inv.role === "industry_supervisor" ? "industry-based" : "institution-based"; throw new Error(`This invitation is for an ${k} supervisor. Your account is registered as: ${p.role.replace(/_/g, " ")}. Sign in with an ${k} supervisor account.`); }
        const st = tbl("students").find((x) => x.id === inv.student_id);
        const col = inv.role === "industry_supervisor" ? "industry_supervisor_id" : "school_supervisor_id";
        const old = clone(st); st[col] = me;
        Object.assign(inv, { status: "accepted", accepted_by: me, accepted_at: new Date().toISOString() });
        tbl("invitations").forEach((i) => { if (i !== inv && i.student_id === inv.student_id && i.role === inv.role && i.status === "pending") i.status = "cancelled"; });
        save(); emit("students", "UPDATE", clone(st), old);
        const sp = tbl("profiles").find((x) => x.id === inv.student_id);
        return delay({ student_id: inv.student_id, student_name: sp?.full_name || "" });
      }
      throw new Error(`Unknown function ${fn}`);
    },
    subscribe(table, cb) {
      (subs[table] = subs[table] || new Set()).add(cb);
      return () => subs[table].delete(cb);
    },
  };
}

function blankStudent(id) {
  return { id, matric_no: "", institution: "", faculty: "", department: "", course: "", level: "",
    company_name: "", company_address: "", company_sector: "", company_size: "", products: "", org_structure: "", org_chart: "", photo: "",
    siwes_phase: "SIWES I", start_date: null, end_date: null,
    industry_supervisor_id: null, school_supervisor_id: null, created_at: new Date().toISOString() };
}

// ------------------------------------------------------------ Demo seed
function seed() {
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  // Placement started on a Monday ~6 weeks ago, lasts 24 weeks
  const today = new Date(); today.setHours(12, 0, 0, 0);
  let start = addDays(today, -42); while (start.getDay() !== 1) start = addDays(start, -1);
  const end = addDays(start, 24 * 7 - 3);

  // Demo signatures: the person's name in a handwriting font, as an SVG image
  const sig = (n) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='260' height='70'><text x='8' y='48' font-family='Brush Script MT, Segoe Script, cursive' font-style='italic' font-size='36' fill='#14306b'>${n}</text></svg>`);
  const P = (id, full_name, email, role, organisation = "", phone = "", job_title = "", institution = "") => ({ id, full_name, email, role, organisation, phone, job_title, institution, signature: sig(full_name.replace(/^(Dr\.|Engr\.)\s*/, "").split(" ").map((w, i, a) => (i < a.length - 1 ? w[0] + "." : w)).join(" ")), created_at: iso(start) });
  const profiles = [
    P("u-admin", "Dr. Funmilayo Adeyemi", "admin@demo.ng", "admin", "SIWES Coordination Unit", "08030000001", "SIWES Coordinator"),
    P("u-ind", "Engr. Chinedu Okafor", "industry@demo.ng", "industry_supervisor", "TechBridge Solutions Ltd", "08030000002", "Senior Software Engineer"),
    P("u-sch", "Dr. Amina Bello", "school@demo.ng", "school_supervisor", "Dept. of Computer Science", "08030000003", "Senior Lecturer", "Miva Open University, Abuja"),
    P("u-sch2", "Prof. Ngozi Okeke", "unilag.lecturer@demo.ng", "school_supervisor", "Dept. of Computer Sciences", "08030000006", "Professor", "University of Lagos, Akoka"),
    P("u-stu", "Daniel Akinbola", "student@demo.ng", "student", "", "08030000004"),
    P("u-stu2", "Grace Eze", "grace@demo.ng", "student", "", "08030000005"),
  ];
  const users = profiles.map((p) => ({ id: p.id, email: p.email, password: "demo1234" }));
  const students = [
    { ...blankStudent("u-stu"), institution: "Miva Open University, Abuja", matric_no: "MIVA/CSC/21/0457", faculty: "Computing", department: "Computer Science",
      course: "B.Sc. Computer Science", level: "300", company_name: "TechBridge Solutions Ltd",
      company_address: "14 Admiralty Way, Lekki Phase 1, Lagos", company_sector: "Information Technology",
      company_size: "Medium", siwes_phase: "SIWES I",
      products: "Custom business software (web and mobile)\nInventory and sales management platform for retail chains\nIT support and network installation\nCloud hosting and DevOps services\nData analytics dashboards",
      org_structure: "TechBridge Solutions is headed by a Managing Director who reports to the Board. Under the MD are three departments: Engineering (led by the Chief Technology Officer), Operations, and Finance & Admin. Engineering is divided into the Software Development unit (frontend, backend and QA teams), the DevOps unit, and the IT Support unit. Interns are attached to the Software Development unit and report to a senior developer who serves as industry-based supervisor.",
      start_date: iso(start), end_date: iso(end), industry_supervisor_id: "u-ind", school_supervisor_id: "u-sch" },
    // A student from another institution, to show the Standard SIWES Report template
    { ...blankStudent("u-stu2"), institution: "University of Lagos, Akoka", matric_no: "190805042", faculty: "Science", department: "Computer Sciences",
      course: "B.Sc. Computer Science", level: "400", company_name: "TechBridge Solutions Ltd", company_size: "Medium",
      company_address: "14 Admiralty Way, Lekki Phase 1, Lagos", company_sector: "Information Technology",
      products: "Custom business software (web and mobile)\nInventory and sales management platform\nIT support and network installation",
      start_date: iso(start), end_date: iso(end), industry_supervisor_id: "u-ind", school_supervisor_id: "u-sch2" },
  ];

  const plan = [
    ["Orientation, company induction and workplace safety briefing. Met the engineering team and set up my workstation.", "Company structure, workplace ethics", "Slack, Jira"],
    ["Installed development environment: Node.js, Git, VS Code, Docker. Cloned the company's starter repositories.", "Environment setup, version control", "Git, Docker, VS Code"],
    ["Studied the internal coding standards and branching strategy. Completed a Git workflow exercise.", "Git branching, pull requests", "GitHub"],
    ["Shadowed a senior developer during a sprint planning meeting and a code review session.", "Agile/Scrum ceremonies", "Jira"],
    ["Wrote my first bug fix: corrected a date-format issue on the invoice page and opened a pull request.", "Debugging, JavaScript dates", "Chrome DevTools"],
    ["Learnt relational database design. Drew an ER diagram for the customer module.", "ER modelling, normalisation", "dbdiagram.io"],
    ["Wrote SQL queries for monthly sales summaries using joins and GROUP BY.", "SQL joins, aggregation", "PostgreSQL, pgAdmin"],
    ["Created database migration scripts for a new 'branches' table.", "Database migrations", "Prisma"],
    ["Built REST API endpoints for branch CRUD operations with input validation.", "REST API design, validation", "Express.js, Postman"],
    ["Wrote unit tests for the branch endpoints and fixed two failing cases.", "Unit testing", "Jest"],
    ["Started React training: components, props and state. Built a small task list app.", "React fundamentals", "React, Vite"],
    ["Converted the branch listing page to React with search and pagination.", "React hooks, API calls", "React, Axios"],
    ["Implemented a form with client-side validation for adding a new branch.", "Form handling, UX", "React Hook Form"],
    ["Paired with a colleague to integrate the branch page with the live API; resolved CORS issues.", "Integration, CORS", "Express, React"],
    ["Presented my branch module demo to the team and received feedback on UI consistency.", "Presentation, feedback", "Google Meet"],
    ["Applied the design-system components to the branch module and improved responsiveness.", "CSS, responsive design", "Tailwind CSS"],
    ["Learnt about authentication with JWT; reviewed how the company secures its APIs.", "Authentication, security", "JWT"],
    ["Added role-based route protection to the admin dashboard.", "Authorization, RBAC", "React Router"],
    ["Assisted the DevOps engineer with a staging deployment and learnt CI pipelines.", "CI/CD", "GitHub Actions"],
    ["Wrote documentation for the branch module API and onboarding notes for new interns.", "Technical writing", "Markdown, Swagger"],
    ["Investigated a slow report query; added an index and reduced run time from 4s to 300ms.", "Query optimisation, indexing", "PostgreSQL EXPLAIN"],
    ["Started work on a CSV export feature for the sales report.", "File generation", "Node streams"],
    ["Completed CSV export and wrote tests; feature merged after code review.", "Testing, code review", "Jest, GitHub"],
    ["Attended a customer support call to understand how clients use the reports.", "Requirements gathering", "Zoom"],
    ["Fixed three UI bugs reported by QA on the dashboard charts.", "Debugging, charts", "Chart.js"],
    ["Learnt Docker Compose and containerised the local development stack.", "Containerisation", "Docker Compose"],
    ["Reviewed a teammate's pull request and suggested improvements to error handling.", "Code review", "GitHub"],
    ["Prepared sprint demo slides and presented the CSV export feature.", "Communication", "Google Slides"],
    ["Began learning automated end-to-end testing for the checkout flow.", "E2E testing", "Playwright"],
    ["Wrote two end-to-end tests for login and branch creation.", "E2E testing", "Playwright"],
  ];
  const log_entries = [];
  let d = new Date(start), i = 0;
  while (d < today && i < plan.length) {
    if (d.getDay() >= 1 && d.getDay() <= 5) {
      const week = Math.floor((d - start) / (7 * 864e5)) + 1;
      const recent = (today - d) / 864e5 < 5;
      if (i === 13) { // one absent day, to show attendance tracking
        log_entries.push({ id: "log-" + i, student_id: "u-stu", entry_date: iso(d), week_no: week, absent: true,
          activities: "Sick leave — attended the university health centre (medical note submitted).", skills: "", tools: "", hours: 0,
          status: "approved", supervisor_comment: "Noted.", reviewed_by: "u-ind", reviewed_at: iso(addDays(d, 1)), created_at: iso(d) });
      } else {
        log_entries.push({ id: "log-" + i, student_id: "u-stu", entry_date: iso(d), week_no: week,
          absent: false, activities: plan[i][0], skills: plan[i][1], tools: plan[i][2], hours: i % 5 === 4 ? 6 : 8,
          status: recent ? "pending" : (i === 9 ? "rejected" : "approved"),
          supervisor_comment: recent ? "" : (i === 9 ? "Please describe which test cases failed and how you fixed them." : (i % 4 === 0 ? "Good work. Keep it up." : "")),
          reviewed_by: recent ? null : "u-ind", reviewed_at: recent ? null : iso(addDays(d, 1)), created_at: iso(d) });
      }
      i++;
    }
    d = addDays(d, 1);
  }
  // The most recent 3 entries are still awaiting the supervisor's review
  log_entries.slice(-3).forEach((l) => Object.assign(l, { status: "pending", supervisor_comment: "", reviewed_by: null, reviewed_at: null }));
  // Grace (University of Lagos): same internship programme, her own logbook
  log_entries.filter((l) => l.student_id === "u-stu").forEach((l, k, arr) => {
    log_entries.push({ ...l, id: "g-" + l.id, student_id: "u-stu2", absent: false, hours: l.absent ? 8 : l.hours,
      activities: l.absent ? "Pair-programmed with another intern on the branch listing page." : l.activities,
      status: k >= arr.length - 3 ? "pending" : "approved", supervisor_comment: "", reviewed_by: k >= arr.length - 3 ? null : "u-ind", reviewed_at: k >= arr.length - 3 ? null : l.reviewed_at });
  });

  const weekly = [
    ["Onboarding week: induction, environment setup, Git workflow and first bug fix.", "Getting used to the large codebase.", "How a professional software team plans and reviews work."],
    ["Database week: ER modelling, SQL reporting queries, migrations and the first REST endpoints.", "Understanding the existing schema relationships.", "Good schema design prevents many bugs later."],
    ["Testing and React: unit tests for endpoints and my first React components.", "Some tests failed because of shared state.", "Isolate tests and mock external services."],
    ["Built and integrated the branch management UI; presented a demo to the team.", "CORS errors during integration.", "Read server logs carefully before changing code."],
  ];
  const reports = weekly.map((w, k) => ({
    id: "rep-w" + (k + 1), student_id: "u-stu", type: "weekly", period_no: k + 1,
    period_start: iso(addDays(start, k * 7)), period_end: iso(addDays(start, k * 7 + 4)),
    summary: w[0], challenges: w[1], lessons: w[2], dept_section: "Engineering / Software Development",
    project: ["Onboarding and invoice date-format fix", "Branch module — database and API", "Branch module — tests and React UI", "Branch module — integration and demo"][k],
    status: k < 3 ? "approved" : "submitted", reviewer_comment: k < 3 ? "Well documented week. Approved." : "",
    reviewed_by: k < 3 ? "u-ind" : null, reviewed_at: k < 3 ? iso(addDays(start, k * 7 + 7)) : null, created_at: iso(addDays(start, k * 7 + 5)) }));
  // Monthly summaries follow calendar months; one for each month already finished
  const monthTexts = [
    ["In my first weeks I completed onboarding, set up my development environment, learnt the company's Git workflow and fixed my first bug. I also studied the database design of the customer module.", "Adjusting to a professional codebase and learning several tools at once.", "Ask questions early and document what you learn."],
    ["This month I delivered the branch management module end to end: database migration, REST API with tests, and a React interface integrated with the live API. I also learnt JWT authentication, role-based access control and CI/CD, and optimised a slow report query.", "CORS errors during integration and some failing tests caused by shared state.", "Reading logs carefully and writing tests early save a lot of time."],
  ];
  for (let m = 0, ms = new Date(start.getFullYear(), start.getMonth(), 1, 12); ; m++) {
    const me = new Date(ms.getFullYear(), ms.getMonth() + 1, 0, 12);
    if (me >= today || m >= monthTexts.length) break;
    const t = monthTexts[m];
    reports.push({ id: "rep-m" + (m + 1), student_id: "u-stu", type: "monthly", period_no: m + 1,
      period_start: iso(m === 0 ? start : ms), period_end: iso(me), summary: t[0], challenges: t[1], lessons: t[2], dept_section: "", project: "",
      status: "approved", reviewer_comment: m === 0 ? "Satisfactory start. Logbook is neat and up to date." : "Good progress observed during the supervisory visit. Keep it up.",
      reviewed_by: "u-sch", reviewed_at: iso(addDays(me, 3)), industry_comment: m === 0 ? "Daniel settled in quickly and is eager to learn." : "Delivered the branch module on schedule. Recommended for more responsibility.",
      industry_comment_by: "u-ind", industry_comment_at: iso(addDays(me, 2)), created_at: iso(addDays(me, 1)) });
    ms = new Date(ms.getFullYear(), ms.getMonth() + 1, 1, 12);
  }
  weekly.slice(0, 3).forEach((w, k) => reports.push({ id: "g-rep-w" + (k + 1), student_id: "u-stu2", type: "weekly", period_no: k + 1,
    period_start: iso(addDays(start, k * 7)), period_end: iso(addDays(start, k * 7 + 6)), summary: w[0], challenges: w[1], lessons: w[2],
    dept_section: "Engineering / Software Development", project: "Branch management module", status: "approved", reviewer_comment: "Approved.",
    reviewed_by: "u-ind", reviewed_at: iso(addDays(start, k * 7 + 7)), created_at: iso(addDays(start, k * 7 + 5)) }));
  reports.forEach((r) => { r.industry_comment = r.industry_comment || ""; r.dept_section = r.dept_section || ""; r.project = r.project || ""; });

  const E = (vals) => Object.fromEntries(["attendance", "punctuality", "work_output", "quality_of_work", "technical_knowledge", "attitude", "discipline", "cooperation", "dependability", "initiative"].map((k, i) => [k, vals[i]]));
  const evaluations = [
    { id: "ev-1", student_id: "u-stu", evaluator_id: "u-ind", evaluator_role: "industry_supervisor", ...E([6, 6, 6, 5, 5, 6, 6, 6, 6, 6]),
      remarks: "Daniel is dependable and learns quickly. He delivered the branch module and CSV export with minimal supervision.",
      overall_comment: "Regular and punctual. Only one day absent, with a valid medical reason.", created_at: iso(today), updated_at: iso(today) },
    { id: "ev-2", student_id: "u-stu", evaluator_id: "u-sch", evaluator_role: "school_supervisor", ...E([6, 5, 5, 5, 5, 6, 6, 5, 5, 6]),
      remarks: "Student demonstrated clear understanding of his tasks during the visitation.",
      overall_comment: "Logbook is well kept and regularly signed by the industry supervisor.", created_at: iso(today), updated_at: iso(today) },
  ];
  evaluations.push({ id: "ev-3", student_id: "u-stu2", evaluator_id: "u-ind", evaluator_role: "industry_supervisor", ...E([6, 6, 5, 5, 5, 6, 6, 6, 5, 5]),
    remarks: "Grace is diligent and works well in a team.", overall_comment: "Regular and punctual.", created_at: iso(today), updated_at: iso(today) });
  const assessments = [{ id: "as-1", student_id: "u-stu", report_score: 72, committee_members: "Dr. Funmilayo Adeyemi (Chair)\nDr. Amina Bello\nMr. Tunde Bakare", entered_by: "u-admin", updated_at: iso(today) }];
  const comments = [
    { id: "c1", student_id: "u-stu", author_id: "u-sch", body: "Hello Daniel, I will visit TechBridge for your SIWES assessment next week Thursday.", created_at: addDays(start, 20).toISOString() },
    { id: "c2", student_id: "u-stu", author_id: "u-stu", body: "Thank you ma. I will inform my industry supervisor.", created_at: addDays(start, 20.2).toISOString() },
    { id: "c3", student_id: "u-stu", author_id: "u-ind", body: "Please add more detail to your testing log entry so I can approve it.", created_at: addDays(start, 15).toISOString() },
  ];
  return { users, session: null, profiles, students, log_entries, reports, evaluations, comments, assessments };
}

const live = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
const DB = live ? SupabaseDB() : LocalDB();
export default DB;
