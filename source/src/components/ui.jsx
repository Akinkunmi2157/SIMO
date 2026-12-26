// Reusable UI pieces
import { useEffect, useRef, useState } from "react";
import * as R from "../lib/rules";
import { useApp } from "../context";
import DB from "../lib/db";
import { STATUS, ROLE, SCORE_ROWS, W, fmt, fmtDay, fmtTime, periodLabel, readImage } from "../lib/logic";
import Icon from "./Icon";
import ChatThread from "./Chat";

export function PageHeader({ title, subtitle, actions, eyebrow }) {
  return (
    <div className="page-head">
      <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function StatCard({ icon, label, value, of, sub, pct, tone = "green" }) {
  return (
    <div className={`card stat2 tone-${tone}`}>
      <div className="stat2-top"><span className="stat2-icon"><Icon name={icon} size={18} /></span><span className="stat2-label">{label}</span></div>
      <div className="stat2-value">{value}{of !== undefined && <span className="of"> / {of}</span>}</div>
      {pct !== undefined && <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>}
      {sub && <div className="stat2-sub">{sub}</div>}
    </div>
  );
}

export function Empty({ icon = "inbox", title, children }) {
  return <div className="empty2"><span className="empty2-icon"><Icon name={icon} size={22} /></span><b>{title}</b>{children && <div className="muted small">{children}</div>}</div>;
}

// Error text shown under a field (role=alert so screen readers announce it)
export const FieldError = ({ msg, id }) => (msg ? <div className="field-err" role="alert" data-err-for={id}>{msg}</div> : null);
// Props for an input that has a validation error
export const errProps = (errs, k) => (errs && errs[k] ? { className: "invalid", "aria-invalid": true } : {});

// Password box with an eye button that shows / hides what was typed
export function PasswordInput({ className = "", ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input {...props} type={show ? "text" : "password"} className={className} autoCapitalize="none" spellCheck={false} />
      <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}>
        <Icon name={show ? "eyeOff" : "eye"} size={18} />
      </button>
    </div>
  );
}

export const Pill = ({ s }) => <span className={`pill ${s}`}>{STATUS[s] || s}</span>;
export const Text = ({ children, as: Tag = "span", ...rest }) => <Tag className="pre" {...rest}>{children}</Tag>;

export function Loading() {
  return <div className="muted">Loading…</div>;
}

export function Modal({ onClose, children }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">{children}</div>
    </div>
  );
}

export function ProgressCards({ st }) {
  return (
    <div className="grid g4">
      <StatCard icon="calendar" label="Training week" value={st.weekNow} of={st.totalWeeks} pct={st.timePct} sub={`${st.timePct || 0}% of the training period`} />
      <StatCard icon="check" label="Attendance" value={st.present} of={st.expected} pct={st.attendance} sub={`${st.attendance}% present · ${st.absent} absent`} tone="blue" />
      <StatCard icon="book" label="Log entries approved" value={st.approved} sub={`${st.pending} pending · ${st.rejected} rejected`} tone="amber" />
      <StatCard icon="clock" label="Hours recorded" value={st.hours} sub={st.logged ? `≈ ${Math.round(st.hours / Math.max(1, st.logged - st.absent))} hrs per day` : "No entries yet"} tone="violet" />
    </div>
  );
}

export function LogEntry({ l, actions }) {
  const { name } = useApp();
  return (
    <div className="entry">
      <div className="meta">
        <b style={{ color: "var(--ink)" }}>{fmtDay(l.entry_date)}</b>
        {l.absent ? <span className="pill rejected">Absent</span> : <span>{l.hours} hrs</span>}
        <Pill s={l.status} /><span className="spacer" />{actions}
      </div>
      <p>{l.absent && <b>Reason: </b>}<Text>{l.activities}</Text></p>
      {l.skills && <div className="small"><b>Skills:</b> {l.skills}</div>}
      {l.tools && <div className="small"><b>Tools/equipment:</b> {l.tools}</div>}
      {l.supervisor_comment && <div className={`feedback ${l.status === "rejected" ? "bad" : ""}`}><b>{name(l.reviewed_by)}:</b> <Text>{l.supervisor_comment}</Text></div>}
    </div>
  );
}

export function ReportItem({ r, actions }) {
  const { name } = useApp();
  return (
    <div className="entry">
      <div className="meta"><b style={{ color: "var(--ink)" }}>{periodLabel(r)}</b><span>{fmt(r.period_start)} – {fmt(r.period_end)}</span><Pill s={r.status} /><span className="spacer" />{actions}</div>
      {(r.dept_section || r.project) && <div className="small">{r.dept_section && <><b>Dept/Section:</b> {r.dept_section} </>}{r.project && <> · <b>Project/Job:</b> {r.project}</>}</div>}
      <p><b>{r.type === "weekly" ? "General description of work/achievement during week" : "Monthly summary of activities"}:</b><br /><Text>{r.summary}</Text></p>
      {r.challenges && <p><b>Challenges:</b><br /><Text>{r.challenges}</Text></p>}
      {r.lessons && <p><b>Lessons learnt:</b><br /><Text>{r.lessons}</Text></p>}
      {r.reviewer_comment && <div className={`feedback ${r.status === "needs_revision" ? "bad" : ""}`}><b>{name(r.reviewed_by)}{r.type === "monthly" ? " (supervising officer)" : ""}:</b> <Text>{r.reviewer_comment}</Text></div>}
      {r.industry_comment && <div className="feedback"><b>{name(r.industry_comment_by)} (additional comment, industry-based supervisor):</b> <Text>{r.industry_comment}</Text></div>}
    </div>
  );
}

export function ScoreTable({ sc }) {
  return (
    <>
      <table className="t"><tbody>
        {SCORE_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td className="right">{sc.marks[k]} / {W[k]}</td></tr>)}
        <tr><td><b>Total score</b></td><td className="right"><b>{sc.final} · {sc.grade}</b></td></tr>
      </tbody></table>
      {!sc.complete && <p className="small muted">Provisional until both supervisors' evaluations and the end-of-training report score are in.</p>}
    </>
  );
}

// Messages between a student and both supervisors (live chat)
export function Thread({ b }) {
  return <div className="card chat-card"><ChatThread sid={b.student.id} height="62vh" /></div>;
}

// Rejects a dot or a tiny scribble: the signature must have enough ink and width
function inkCheck(canvas) {
  const { width: w, height: h } = canvas, d = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  let ink = 0, minX = w, maxX = 0, minY = h, maxY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { ink++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (ink < 250 || maxX - minX < 80 || maxY - minY < 12) return "That doesn't look like a full signature — please sign properly across the box.";
  return "";
}

// Signature pad: draw with mouse/finger, or upload a scanned signature
export function SignaturePad({ current, onSave }) {
  const { toast, safe } = useApp();
  const c = useRef(), drawing = useRef(false), [dirty, setDirty] = useState(false);
  const ctx = () => { const x = c.current.getContext("2d"); x.lineWidth = 2.2; x.lineCap = "round"; x.strokeStyle = "#14306b"; return x; };
  const pos = (e) => { const r = c.current.getBoundingClientRect(); return [(e.clientX - r.left) * (c.current.width / r.width), (e.clientY - r.top) * (c.current.height / r.height)]; };
  return (
    <div className="sigbox">
      <div className="small muted">Your signature is printed on the logbook pages you sign.</div>
      <canvas id="sigpad" ref={c} width="460" height="130"
        onPointerDown={(e) => { drawing.current = true; setDirty(true); c.current.setPointerCapture(e.pointerId); const x = ctx(); x.beginPath(); x.moveTo(...pos(e)); }}
        onPointerMove={(e) => { if (drawing.current) { const x = ctx(); x.lineTo(...pos(e)); x.stroke(); } }}
        onPointerUp={() => (drawing.current = false)} />
      <div className="row">
        <button type="button" className="btn sm" onClick={() => { ctx().clearRect(0, 0, 460, 130); setDirty(false); }}>Clear</button>
        <label className="btn sm" style={{ margin: 0, fontWeight: 400 }}>Upload image
          <input type="file" accept="image/*" hidden onChange={async (e) => onSave(await safe(() => readImage(e.target.files[0], 500, "image/png")))} /></label>
        <button type="button" className="btn sm primary" id="sigSave" onClick={() => { const m = !dirty ? "Draw your signature first" : inkCheck(c.current); if (m) return toast(m, true); onSave(c.current.toDataURL("image/png")); }}>Save signature</button>
        {current ? <><span className="small muted">Current:</span><img src={current} alt="signature" style={{ height: 36, borderBottom: "1px solid #ccc" }} /></> : <span className="small muted">No signature saved yet.</span>}
      </div>
    </div>
  );
}
