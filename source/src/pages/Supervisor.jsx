// Supervisors: pages waiting for a signature, their students, and signing
import { useEffect, useMemo, useState } from "react";
import DB from "../lib/db";
import { useApp, useLogbook } from "../context";
import { covers, fmt, fmtDay, needsMySignature, pageTitle } from "../lib/logic";
import Icon from "../components/Icon";
import MessageStudents from "../components/MessageStudents";
import Signers, { PageStatus } from "../components/Signers";
import { Empty, Loading, Modal, PageHeader, SignaturePad } from "../components/ui";

// The supervisor's students (light records) with their names
function useStudents() {
  const { me, profiles, name, cache } = useApp();
  const [list, setList] = useState(() => cache.current.students || null);
  useEffect(() => {
    let alive = true;
    DB.myStudents().then((r) => { cache.current.students = r; if (alive) setList(r); }).catch((e) => { console.error(e); if (alive) setList((l) => l || []); });
    return () => { alive = false; };
  }, [me.id, profiles, cache]);
  return useMemo(() => list?.map((s) => ({ ...s, name: name(s.id) })).sort((a, b) => a.name.localeCompare(b.name)), [list, name]);
}

// Pages still missing a signature. Updates by itself when a student sends one, and when the user returns to this tab
function useUnsigned() {
  const { me, cache } = useApp();
  const [pages, setPages] = useState(() => cache.current.unsigned || null);
  useEffect(() => {
    let alive = true;
    const get = () => DB.unsignedPages().then((r) => { cache.current.unsigned = r; if (alive) setPages(r); }).catch((e) => { console.error(e); if (alive) setPages((p) => p || []); });
    get();
    const off = DB.subscribe("logbook_pages", get);
    window.addEventListener("focus", get);
    return () => { alive = false; off(); window.removeEventListener("focus", get); };
  }, [me.id, cache]);
  return pages;
}

export function SupervisorDashboard() {
  const { me } = useApp();
  const students = useStudents(), pages = useUnsigned();
  const [find, setFind] = useState("");
  const [writing, setWriting] = useState(false);
  if (!pages || !students) return <Loading />;
  const rows = students.map((s) => ({ s, todo: pages.filter((p) => p.student_id === s.id && needsMySignature(p, s, me.id)) }));
  const waiting = rows.filter((r) => r.todo.length), total = waiting.reduce((n, r) => n + r.todo.length, 0);
  const words = find.trim().toLowerCase();
  const shown = rows.filter(({ s }) => `${s.name} ${s.matric_no} ${s.company_name}`.toLowerCase().includes(words));
  const titles = (r) => r.todo.slice(0, 3).map((p) => pageTitle(p, r.s)).join(", ") + (r.todo.length > 3 ? ` and ${r.todo.length - 3} more` : "");
  return (
    <>
      <PageHeader title={`Hello, ${me.full_name}`} subtitle={total ? `${total} page${total === 1 ? "" : "s"} waiting for your signature` : "Nothing is waiting for your signature"}
        actions={students.length > 0 && <button className="btn" onClick={() => setWriting(true)}><Icon name="send" size={15} /> Message students</button>} />
      {writing && <MessageStudents students={students} onClose={() => setWriting(false)} />}
      <div className="stack">
        <div className="card"><div className="card-h"><h3>To sign</h3></div>
          {waiting.length ? waiting.map((r) => (
            <a key={r.s.id} className="linkrow" href={`#/student/${r.s.id}`}><span><b>{r.s.name}</b><small>{titles(r)}</small></span><span className="btn sm primary">Open {r.todo.length > 1 ? `(${r.todo.length})` : ""}</span></a>))
            : <Empty icon="check" title="You're up to date">When a student gives you access to a page, it appears here.</Empty>}
        </div>
        <div className="card"><div className="card-h"><h3>My students{students.length > 1 ? ` (${students.length})` : ""}</h3></div>
          {students.length > 6 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by name, matric number or company" aria-label="Search students" style={{ marginBottom: ".6rem" }} />}
          {shown.map(({ s }) => (
            <a key={s.id} className="linkrow" href={`#/student/${s.id}`}><span><b>{s.name}</b><small>{[s.matric_no, s.company_name].filter(Boolean).join(" · ")}</small></span><Icon name="arrow" size={16} /></a>))}
          {!students.length && <Empty icon="users" title="No students yet">Open the link your student sent you to be added.</Empty>}
          {students.length > 0 && !shown.length && <p className="muted">No student matches “{find}”.</p>}
          {students.length > 0 && <p className="small muted" style={{ margin: ".6rem 0 0" }}>To add another student, open the link they send you while signed in here.</p>}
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
  const [writing, setWriting] = useState(false);
  if (!b || !students) return <Loading />;
  const s = students.find((x) => x.id === sid);
  if (!s) return <Empty icon="users" title="This student isn't linked to you"><a href="#/dashboard">Back to dashboard</a></Empty>;
  const mine = (p) => needsMySignature(p, s, me.id);
  const pages = b.pages.slice().sort((x, y) => mine(y) - mine(x) || (x.period_start < y.period_start ? 1 : -1));
  const close = () => setAct(null), done = () => { setAct(null); reload(); };
  const A = act && { sign: SignModal, back: ReturnModal }[act.type];
  return (
    <>
      <a href="#/dashboard" className="small">← Dashboard</a>
      <PageHeader title={s.name} subtitle={[s.matric_no, s.institution, s.company_name].filter(Boolean).join(" · ")}
        actions={<button className="btn" onClick={() => setWriting(true)}><Icon name="send" size={15} /> Message {s.name.split(" ")[0]}</button>} />
      {writing && <MessageStudents students={students} first={s} onClose={() => setWriting(false)} />}
      <div className="stack">
        {pages.length ? pages.map((p) => {
          const logs = p.kind === "month" ? [] : b.logs.filter((l) => covers(p, l.entry_date));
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
