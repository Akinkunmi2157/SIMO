// Supervisors: pages waiting for a signature, their students, and signing
import { useEffect, useState } from "react";
import DB from "../lib/db";
import { useApp, useLogbook } from "../context";
import { fmt, fmtDay, iso, needsMySignature, pageTitle } from "../lib/logic";
import Icon from "../components/Icon";
import Signers, { PageStatus } from "../components/Signers";
import { Empty, Loading, Modal, PageHeader, SignaturePad } from "../components/ui";

function useStudents() {
  const { me, profiles, name, cache } = useApp();
  const [list, setList] = useState(() => cache.current.students || null);
  useEffect(() => {
    let alive = true;
    DB.list("students").then((r) => { cache.current.students = r; if (alive) setList(r); }).catch((e) => { console.error(e); if (alive) setList([]); });
    return () => { alive = false; };
  }, [me.id, profiles, cache]);
  return list?.map((s) => ({ ...s, name: name(s.id) }));
}

export function SupervisorDashboard() {
  const { me } = useApp();
  const [b] = useLogbook(undefined, true);
  const students = useStudents();
  if (!b || !students) return <Loading />;
  const todo = b.pages.filter((p) => needsMySignature(p, me.role));
  const by = (id) => students.find((s) => s.id === id);
  return (
    <>
      <PageHeader title={`Hello, ${me.full_name}`} subtitle={todo.length ? `${todo.length} page${todo.length === 1 ? "" : "s"} waiting for your signature` : "Nothing is waiting for your signature"} />
      <div className="stack">
        <div className="card"><div className="card-h"><h3>To sign</h3></div>
          {todo.length ? todo.map((p) => (
            <a key={p.id} className="linkrow" href={`#/student/${p.student_id}`}><span><b>{by(p.student_id)?.name} · {pageTitle(p, by(p.student_id))}</b><small>Sent {fmt(iso(p.sent_at))}</small></span><span className="btn sm primary">Open</span></a>))
            : <Empty icon="check" title="You're up to date">When a student gives you access to a page, it appears here.</Empty>}
        </div>
        <div className="card"><div className="card-h"><h3>My students</h3></div>
          {students.length ? students.map((s) => (
            <a key={s.id} className="linkrow" href={`#/student/${s.id}`}><span><b>{s.name}</b><small>{[s.matric_no, s.company_name].filter(Boolean).join(" · ")}</small></span><Icon name="arrow" size={16} /></a>))
            : <Empty icon="users" title="No students yet">Open the link your student sent you to be added.</Empty>}
        </div>
      </div>
    </>
  );
}

function SignModal({ p, title, onClose, onDone }) {
  const { me, safe, refresh } = useApp();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const sign = async () => { setBusy(true); try { await safe(() => DB.rpc("sign_page", { page_id: p.id, comment }), "Signed"); onDone(); } catch { /* shown */ } finally { setBusy(false); } };
  return (
    <Modal onClose={onClose} label="Sign page">
      <h2>Sign {title}</h2>
      {me.signature ? <>
        <label htmlFor="sign-comment">Comment <span className="muted">(optional)</span></label>
        <textarea id="sign-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        <div className="sign-preview"><img src={me.signature} alt="Your signature" /><small>{me.full_name}</small></div>
        <p className="small muted">Your signature can't be removed after you sign.</p>
        <div className="row modal-actions"><button className="btn primary" disabled={busy} onClick={sign}>Sign</button><button className="btn" onClick={onClose}>Cancel</button></div>
      </> : <><p>Add your signature once. We'll use it each time you sign.</p>
        <SignaturePad onSave={async (url) => { await safe(() => DB.saveSignature(me.id, url), "Signature saved"); refresh(); }} /></>}
    </Modal>
  );
}

function ReturnModal({ p, title, onClose, onDone }) {
  const { safe } = useApp();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); setBusy(true); try { await safe(() => DB.rpc("return_page", { page_id: p.id, note }), "Sent back to the student"); onDone(); } catch { /* shown */ } finally { setBusy(false); } };
  return (
    <Modal onClose={onClose} label="Send back for correction">
      <form onSubmit={submit}><h2>Send back {title}</h2>
        <label htmlFor="return-note">What should the student correct?</label>
        <textarea id="return-note" required autoFocus rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
        {(p.industry_signed_at || p.school_signed_at) && <p className="small muted">The other supervisor has signed this page and will need to sign it again.</p>}
        <div className="row modal-actions"><button className="btn primary" disabled={busy || !note.trim()}>Send back</button><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

export function StudentPages({ sid }) {
  const { me } = useApp();
  const [b, reload] = useLogbook(sid);
  const students = useStudents();
  const [act, setAct] = useState(null);
  if (!b || !students) return <Loading />;
  const s = students.find((x) => x.id === sid);
  if (!s) return <Empty icon="users" title="This student isn't linked to you"><a href="#/dashboard">Back to dashboard</a></Empty>;
  const mine = (p) => needsMySignature(p, me.role);
  const pages = b.pages.slice().sort((x, y) => mine(y) - mine(x) || (x.period_start < y.period_start ? 1 : -1));
  const close = () => setAct(null), done = () => { setAct(null); reload(); };
  const A = act && { sign: SignModal, back: ReturnModal }[act.type];
  return (
    <>
      <a href="#/dashboard" className="small">← Dashboard</a>
      <PageHeader title={s.name} subtitle={[s.matric_no, s.institution, s.company_name].filter(Boolean).join(" · ")} />
      <div className="stack">
        {pages.length ? pages.map((p) => {
          const logs = p.kind === "month" ? [] : b.logs.filter((l) => l.entry_date >= p.period_start && l.entry_date <= p.period_end);
          const title = pageTitle(p, s);
          return (
            <section key={p.id} className="card signpage" aria-label={title}>
              <div className="card-h"><div><h3>{title}</h3>{p.kind === "week" && <small className="muted">{fmt(p.period_start)} – {fmt(p.period_end)}</small>}</div><span className="spacer" /><PageStatus p={p} /></div>
              {logs.map((l) => <div key={l.id} className="day"><div className="day-name"><b>{fmtDay(l.entry_date)}</b></div><div className="day-text pre">{l.absent && <b>Absent: </b>}{l.activities}</div></div>)}
              {p.summary && <p className="pre">{p.kind === "week" && <b>General description: </b>}{p.summary}</p>}
              {p.dept_section && <p><b>Department / section: </b>{p.dept_section}</p>}{p.project && <p><b>Project / job: </b>{p.project}</p>}
              <Signers p={p} />
              {mine(p) && <div className="row modal-actions"><button className="btn primary" onClick={() => setAct({ type: "sign", p, title })}><Icon name="pen" size={15} /> Sign</button><button className="btn" onClick={() => setAct({ type: "back", p, title })}>Send back for correction</button></div>}
            </section>);
        }) : <Empty icon="book" title="Nothing to sign yet">{s.name} hasn't given you access to any pages.</Empty>}
      </div>
      {A && <A p={act.p} title={act.title} onClose={close} onDone={done} />}
    </>
  );
}
