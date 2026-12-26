// Industry / institution supervisor: list of assigned students
import DB from "../lib/db";
import { useApp, useLoad } from "../context";
import { ROLE, stats } from "../lib/logic";
import { Empty, Loading, PageHeader, StatCard } from "../components/ui";
import Icon from "../components/Icon";
import { initials } from "../lib/logic";

// Load the full bundle for many students at once (used by supervisor and admin overviews)
export async function loadBundles(studs, prof) {
  return Promise.all(studs.map(async (s) => {
    const [logs, reports, evals, assess] = await Promise.all([
      DB.list("log_entries", { student_id: s.id }), DB.list("reports", { student_id: s.id }),
      DB.list("evaluations", { student_id: s.id }), DB.list("assessments", { student_id: s.id }),
    ]);
    return { profile: prof(s.id) || { id: s.id, full_name: "Student" }, student: s, logs, reports, evals, comments: [], assessment: assess[0] || null };
  }));
}

export function SupervisorDashboard() {
  const { me, prof } = useApp();
  const isInd = me.role === "industry_supervisor";
  const [bundles] = useLoad(async () => {
    const key = isInd ? "industry_supervisor_id" : "school_supervisor_id";
    return loadBundles(await DB.list("students", { [key]: me.id }), prof);
  }, [me.id, prof]);
  if (!bundles) return <Loading />;
  const pendingFor = (b) => (isInd
    ? b.logs.filter((l) => l.status === "pending").length + b.reports.filter((r) => r.type === "weekly" && r.status === "submitted").length
    : b.reports.filter((r) => r.type === "monthly" && r.status === "submitted").length);
  const evaluated = (b) => b.evals.some((e) => e.evaluator_role === me.role);
  return (
    <>
      <PageHeader eyebrow={ROLE[me.role]} title={`Welcome, ${me.full_name}`}
        subtitle={isInd ? "Review and approve your trainees' daily log entries and weekly records, and add your comment on their monthly summaries."
          : "Comment on and approve your students' monthly summaries, and complete the end-of-training assessment."} />
      <div className="grid g4">
        <StatCard icon="users" label="Assigned students" value={bundles.length} sub={bundles.length ? "Assigned by the SIWES coordinator" : "None assigned yet"} />
        <StatCard icon="inbox" label="Awaiting your review" value={bundles.reduce((a, b) => a + pendingFor(b), 0)} sub={isInd ? "Log entries and weekly records" : "Monthly summaries"} tone="amber" />
        <StatCard icon="award" label="Evaluations outstanding" value={bundles.filter((b) => !evaluated(b)).length} sub="End-of-training evaluation" tone="violet" />
        <StatCard icon="check" label="Up to date" value={bundles.filter((b) => !pendingFor(b)).length} of={bundles.length} sub="Students with nothing pending" tone="blue" />
      </div>
      <div className="card" style={{ marginTop: "1rem" }}>
        <div className="card-h"><h3>Your students</h3></div>
        {bundles.length ? (
          <table className="t"><thead><tr><th>Student</th><th>Placement</th><th>Progress</th><th>Awaiting review</th><th>Evaluation</th><th /></tr></thead><tbody>
            {bundles.map((b) => {
              const st = stats(b), pend = pendingFor(b);
              return (
                <tr key={b.student.id}>
                  <td><div className="who-cell"><span className="avatar sm">{b.student.photo ? <img src={b.student.photo} alt="" /> : initials(b.profile.full_name)}</span><div><b>{b.profile.full_name}</b><br /><span className="small muted">{b.student.matric_no} · {b.student.department}</span></div></div></td>
                  <td>{b.student.company_name || "—"}<br /><span className="small muted">Week {st.weekNow} of {st.totalWeeks}</span></td>
                  <td style={{ minWidth: 130 }}><div className="small">{st.present}/{st.expected} days · {st.attendance}%</div><div className="bar"><i style={{ width: `${st.attendance}%` }} /></div></td>
                  <td>{pend ? <span className="pill pending">{pend} pending</span> : <span className="pill approved">Up to date</span>}</td>
                  <td>{evaluated(b) ? <span className="pill approved">Done</span> : <span className="pill pending">Not yet</span>}</td>
                  <td className="right"><a className="btn sm primary" href={`#/student/${b.student.id}`}>Open</a></td>
                </tr>);
            })}
          </tbody></table>
        ) : <Empty icon="users" title="No students linked yet">Ask your students to send you their SIMO invite link (from their Placement &amp; Bio-data page) — open it and you're linked instantly. The SIWES coordinator can also assign students to you.</Empty>}
      </div>
    </>
  );
}
