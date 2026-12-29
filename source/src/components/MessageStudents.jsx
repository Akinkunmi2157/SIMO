// A supervisor writes one message to all their students (@all) or to the ones they name. Each student gets their own email.
import { useId, useState } from "react";
import DB from "../lib/db";
import { useApp } from "../context";
import Icon from "./Icon";
import { Modal } from "./ui";

export default function MessageStudents({ students, first, onClose }) {
  const { me, safe, toast } = useApp();
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState(first ? [first] : []);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();
  const words = text.trim().replace(/^@/, "").toLowerCase();
  const options = all ? [] : [
    ...(!picked.length && ("all everyone".includes(words)) ? [{ id: "all", name: "@all", more: `Everyone (${students.length})` }] : []),
    ...students.filter((s) => !picked.some((p) => p.id === s.id) && s.name.toLowerCase().includes(words)).slice(0, 6).map((s) => ({ ...s, more: s.matric_no })),
  ];
  const pick = (o) => { if (!o) return; if (o.id === "all") setAll(true); else setPicked([...picked, o]); setText(""); setAt(0); };
  const drop = () => { if (all) setAll(false); else setPicked(picked.slice(0, -1)); };
  const keys = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setAt((at + (e.key === "ArrowDown" ? 1 : options.length - 1)) % Math.max(1, options.length)); }
    else if (e.key === "Enter" || (e.key === "Tab" && words && options.length)) { e.preventDefault(); if (open && (words || e.key === "Enter")) pick(options[at]); }
    else if (e.key === "Backspace" && !text) drop();
    else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
  };
  const n = all ? students.length : picked.length;
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await safe(() => DB.messageStudents(all ? "all" : picked.map((p) => p.id), body.trim()));
      if (r.failed.length) toast(`Sent to ${r.sent}. Not delivered to: ${r.failed.join(", ")}`, true);
      else toast(`Sent to ${r.sent} student${r.sent === 1 ? "" : "s"}`);
      onClose();
    } catch { /* message already shown */ } finally { setBusy(false); }
  };
  const chips = all ? [{ id: "all", name: `@all (${students.length})` }] : picked;
  return (
    <Modal onClose={onClose} label="Message students">
      <form onSubmit={send}>
        <h2>Message students</h2>
        <label htmlFor={`${id}-to`}>To</label>
        <div className="tobox">
          {chips.map((c) => <span key={c.id} className="chip">{c.name}<button type="button" aria-label={`Remove ${c.name}`} onClick={() => (all ? setAll(false) : setPicked(picked.filter((p) => p.id !== c.id)))}>×</button></span>)}
          {!all && <input id={`${id}-to`} value={text} autoComplete="off" autoFocus={!first} role="combobox" aria-expanded={open && options.length > 0} aria-controls={`${id}-list`} aria-activedescendant={open && options[at] ? `${id}-${options[at].id}` : undefined}
            placeholder={picked.length ? "Add another" : "Type @all or a student's name"} onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={keys} />}
          {open && options.length > 0 && <ul className="tolist" id={`${id}-list`} role="listbox">{options.map((o, i) => (
            <li key={o.id} id={`${id}-${o.id}`} role="option" aria-selected={i === at} className={i === at ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); pick(o); }}><b>{o.name}</b><small>{o.more}</small></li>))}</ul>}
          {open && words && !options.length && !all && <ul className="tolist"><li className="none">No student matches “{text}”</li></ul>}
        </div>
        <label htmlFor={`${id}-body`}>Message</label>
        <textarea id={`${id}-body`} rows={6} required maxLength={3000} autoFocus={Boolean(first)} value={body} onChange={(e) => setBody(e.target.value)} />
        <p className="small muted" style={{ margin: ".5rem 0 0" }}>Each student gets their own email starting “Hello {picked[0] && !all ? picked[0].name.split(" ")[0] : "[their name]"},”. Replies go to {me.email}.</p>
        <div className="row modal-actions"><button className="btn primary" disabled={busy || !n || !body.trim()}><Icon name="send" size={15} /> {busy ? "Sending…" : n ? `Send to ${n} student${n === 1 ? "" : "s"}` : "Send"}</button><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
