// SIWES coordinator (admin): overview, supervisor assignment, users
import DB from "../lib/db";
import { useApp, useLoad } from "../context";
import { ROLE, SCORE_ROWS, W, csvCell, download, score, stats } from "../lib/logic";
import { Loading, PageHeader, StatCard } from "../components/ui";
import Icon from "../components/Icon";
import { loadBundles } from "./Supervisor";

export function AdminOverview() {
  const { profiles, prof, name } = useApp();
  const [rows] = useLoad(async () => {
    const studs = (await DB.list("students")).filter((s) => prof(s.id)?.role === "student");
    return (await loadBundles(studs, prof)).map((b) => { const st = stats(b); return { b, st, sc: score(b, st) }; });
  }, [prof]);
  if (!rows) return <Loading />;
  const count = (r) => profiles.filter((p) => p.role === r).length;
  const exportCSV = () => {
    const head = ["Name", "Matric No", "Department", "Company", "Industry Supervisor", "Institution Supervisor", "Days Present", "Days Absent", "Working Days", "Hours",
      ...SCORE_ROWS.map(([k, l]) => `${l} (/${W[k]})`), "Total", "Grade"];
    const lines = rows.map(({ b, st, sc }) => [b.profile.full_name, b.student.matric_no, b.student.department, b.student.company_name, name(b.student.industry_supervisor_id), name(b.student.school_supervisor_id),
      st.present, st.absent, st.expected, st.hours, ...SCORE_ROWS.map(([k]) => sc.marks[k]), sc.final, sc.grade].map(csvCell).join(","));
    download("siwes-summary.csv", [head.map(csvCell).join(","), ...lines].join("\n"), "text/csv");
  };
  return (
    <>
      <PageHeader eyebrow="SIWES coordination" title="Overview" subtitle="Every student on SIMO, their supervisors, attendance and current score."
        actions={<button className="btn" id="csv" onClick={exportCSV}><Icon name="file" size={16} /> Export summary (CSV)</button>} />
      <div className="grid g4">
        <StatCard icon="users" label="Students" value={rows.length} sub="Registered on SIMO" />
        <StatCard icon="building" label="Industry supervisors" value={count("industry_supervisor")} tone="blue" />
        <StatCard icon="school" label="Institution supervisors" value={count("school_supervisor")} tone="violet" />
        <StatCard icon="link" label="Missing a supervisor" value={rows.filter(({ b }) => !b.student.industry_supervisor_id || !b.student.school_supervisor_id).length} sub="Assign under Assign Supervisors" tone="amber" />
      </div>
      <div className="card" style={{ marginTop: "1rem" }}>
        <table className="t"><thead><tr><th>Student</th><th>Company</th><th>Supervisors</th><th>Attendance</th><th>Pending</th><th>Score</th><th /></tr></thead><tbody>
          {rows.length ? rows.map(({ b, st, sc }) => (
            <tr key={b.student.id}>
              <td><b>{b.profile.full_name}</b><br /><span className="small muted">{b.student.matric_no}</span></td>
              <td>{b.student.company_name || "—"}</td>
              <td className="small">I: {name(b.student.industry_supervisor_id)}<br />S: {name(b.student.school_supervisor_id)}</td>
              <td>{st.present}/{st.expected} ({st.attendance}%)</td><td>{st.pending + st.repPending}</td>
              <td><b>{sc.final} {sc.grade}</b>{!sc.complete && <><br /><span className="small muted">provisional</span></>}</td>
              <td className="right"><a className="btn sm primary" href={`#/student/${b.student.id}`}>Open</a></td>
            </tr>)) : <tr><td colSpan="7"><div className="empty">No students yet.</div></td></tr>}
        </tbody></table>
      </div>
    </>
  );
}

export function AssignSupervisors() {
  const { profiles, prof, name, safe } = useApp();
  const [studs] = useLoad(async () => (await DB.list("students")).filter((s) => prof(s.id)?.role === "student"), [prof]);
  if (!studs) return <Loading />;
  const Sel = ({ s, k, role }) => (
    <select data-sid={s.id} data-k={k} defaultValue={s[k] || ""} onChange={(e) => safe(() => DB.update("students", s.id, { [k]: e.target.value || null }), "Assignment saved")}>
      <option value="">— Not assigned —</option>
      {profiles.filter((p) => p.role === role).map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.organisation ? ` (${p.organisation})` : ""}</option>)}
    </select>
  );
  return (
    <>
      <h1>Assign Supervisors</h1>
      <p className="muted">Each student needs one industry-based and one institution-based supervisor. Changes save immediately.</p>
      <div className="card"><table className="t"><thead><tr><th>Student</th><th>Company</th><th>Industry supervisor</th><th>Institution supervisor</th></tr></thead><tbody>
        {studs.length ? studs.map((s) => (
          <tr key={s.id}><td><b>{name(s.id)}</b><br /><span className="small muted">{s.matric_no}</span></td><td>{s.company_name || "—"}</td>
            <td><Sel s={s} k="industry_supervisor_id" role="industry_supervisor" /></td><td><Sel s={s} k="school_supervisor_id" role="school_supervisor" /></td></tr>))
          : <tr><td colSpan="4"><div className="empty">No students yet.</div></td></tr>}
      </tbody></table></div>
    </>
  );
}

export function Users() {
  const { me, profiles, refresh, safe } = useApp();
  const change = async (p, role) => {
    await safe(async () => {
      await DB.update("profiles", p.id, { role });
      if (role === "student" && DB.mode === "demo" && !(await DB.get("students", p.id))) await DB.insert("students", { id: p.id, institution: "" });
    }, "Role updated");
    refresh();
  };
  return (
    <>
      <h1>Users</h1>
      <p className="muted">Change a user's role here. New users sign up themselves; admins can only be created by an existing admin.</p>
      <div className="card"><table className="t"><thead><tr><th>Name</th><th>Email</th><th>Organisation</th><th>Role</th></tr></thead><tbody>
        {profiles.map((p) => (
          <tr key={p.id}><td><b>{p.full_name}</b></td><td>{p.email}</td><td>{p.organisation}</td>
            <td><select value={p.role} disabled={p.id === me.id} onChange={(e) => change(p, e.target.value)}>
              {Object.entries(ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td></tr>))}
      </tbody></table></div>
    </>
  );
}
