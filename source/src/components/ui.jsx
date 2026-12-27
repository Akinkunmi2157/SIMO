// Reusable UI pieces
import { useEffect, useRef, useState } from "react";
import { useApp } from "../context";
import { readImage } from "../lib/logic";
import Icon from "./Icon";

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

export function Loading() {
  return <div className="muted">Loading…</div>;
}

export function Modal({ onClose, label, children }) {
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </div>
  );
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
          <input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files[0]; if (file) onSave(await safe(() => readImage(file, 500, "image/png"))); }} /></label>
        <button type="button" className="btn sm primary" id="sigSave" onClick={() => { const m = !dirty ? "Draw your signature first" : inkCheck(c.current); if (m) return toast(m, true); onSave(c.current.toDataURL("image/png")); }}>Save signature</button>
        {current ? <><span className="small muted">Current:</span><img src={current} alt="signature" style={{ height: 36, borderBottom: "1px solid #ccc" }} /></> : <span className="small muted">No signature saved yet.</span>}
      </div>
    </div>
  );
}
