// Student's dashboard: what to do now, their supervisors, and what is still to be signed
import { useApp, useLogbook } from "../context";
import { D, fullySigned, iso, pageTitle, today, weekOf } from "../lib/logic";
import Icon from "../components/Icon";
import InviteSupervisors from "../components/Invites";
import { PageStatus } from "../components/Signers";
import { Loading, PageHeader, StatCard } from "../components/ui";

export default function StudentDashboard() {
  const { me, myStudent: s } = useApp();
  const [b] = useLogbook(me.id, true);
  if (!b) return <Loading />;
  const now = iso(today()), started = now >= s.start_date, ended = now > s.end_date;
  const written = b.logs.some((l) => l.entry_date === now);
  const returned = b.pages.filter((p) => p.status === "returned");
  const waiting = b.pages.filter((p) => p.status === "sent" && !fullySigned(p));
  const total = weekOf(s, s.end_date), week = Math.min(total, weekOf(s, now));
  const list = [...returned, ...waiting];
  return (
    <>
      <PageHeader title={`Hello, ${me.full_name.split(" ")[0]}`} subtitle={`${s.company_name} · ${!started ? "your training hasn't started yet" : ended ? "training finished" : `week ${week} of ${total}`}`}
        actions={started && <a className="btn primary" href="#/logbook"><Icon name="pen" size={16} /> {written || ended ? "Open my logbook" : "Write today's entry"}</a>} />
      <div className="grid g3">
        <StatCard icon="book" label="Days written" value={b.logs.length} />
        <StatCard icon="clock" label="Waiting for signatures" value={waiting.length} tone="amber" />
        <StatCard icon="check" label="Signed by both" value={b.pages.filter(fullySigned).length} tone="blue" />
      </div>
      <div className="stack">
        <InviteSupervisors />
        {!me.signature && <div className="card row"><span><b>Add your signature.</b> You need it before you can give supervisors access.</span><span className="spacer" /><a className="btn sm" href="#/details">Add signature</a></div>}
        {list.length > 0 && <div className="card">
          <div className="card-h"><h3>In progress</h3></div>
          {list.map((p) => (
            <a key={p.id} className="linkrow" href="#/logbook"><span><b>{pageTitle(p, s)}</b>{p.return_note && <small>{p.returned_by}: “{p.return_note}”</small>}
              {p.status === "sent" && <small>{[!p.industry_signed_at && "industry", !p.school_signed_at && "school"].filter(Boolean).join(" and ")} supervisor still to sign</small>}</span><PageStatus p={p} /></a>))}
        </div>}
        {D(s.start_date) > today() && <p className="muted">You can start writing on your first day of training.</p>}
      </div>
    </>
  );
}
