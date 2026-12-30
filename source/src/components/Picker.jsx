// A text box with a searchable list of suggestions. Anything not on the list can simply be typed.
import { useMemo, useRef, useState } from "react";
import Icon from "./Icon";

export const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const keys = new WeakMap(); // search text of each row, worked out once
const keyOf = (r) => { let k = keys.get(r); if (!k) keys.set(r, k = norm(`${r.name} ${r.abbr || ""} ${r.hidden || ""} ${r.type}`)); return k; };
// Names that start with what was typed come first, then names that contain it, then other matches
const rank = (r, q) => { const n = norm(r.name); return n.startsWith(q) ? 0 : ` ${n}`.includes(` ${q}`) ? 1 : 2; };

// rows: [{ name, type, abbr (shown), hidden (search words only) }]   filters: [[label, (row) => boolean]]
export default function Picker({ rows, value, onChange, name, label, id = name, filters, required }) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false); // false = just opened: show everything, whatever is already in the box
  const [filter, setFilter] = useState(0);
  const [active, setActive] = useState(0);
  const listRef = useRef(), box = useRef();
  const text = value || "", q = typing ? norm(text) : "";

  const matches = useMemo(() => {
    const words = q.split(" ").filter(Boolean), keep = filters?.[filter][1] || (() => true);
    const found = rows.filter((r) => keep(r) && words.every((w) => keyOf(r).includes(w)));
    return (q ? found.sort((a, b) => rank(a, q) - rank(b, q)) : found).slice(0, q ? 80 : 600);
  }, [rows, q, filter, filters]);
  const exact = q && matches.some((m) => norm(m.name) === q), own = q && !exact;
  const options = own ? [...matches, { name: text.trim(), type: "Use what I typed", custom: true }] : matches;

  const close = () => { setOpen(false); setTyping(false); };
  const choose = (o) => { onChange(o.name); close(); };
  const move = (n) => { setOpen(true); setActive(Math.max(0, Math.min(n, options.length - 1))); requestAnimationFrame(() => listRef.current?.querySelector(".active")?.scrollIntoView({ block: "nearest" })); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(open ? active + 1 : 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(active - 1); }
    else if (e.key === "Enter" && open && !exact && options[active]) { e.preventDefault(); choose(options[active]); }
    else if (e.key === "Escape") close();
  };
  const show = () => { if (!open) { setOpen(true); setActive(0); } };
  // On phones the keyboard covers the bottom half, so bring the box up and leave room for the list
  const focus = () => { show(); if (window.matchMedia("(max-width: 900px)").matches) setTimeout(() => box.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 250); };

  return (
    <div className="picker" ref={box}>
      <input id={id} name={name} autoComplete="off" required={required} value={text} aria-label={label}
        onFocus={focus} onClick={show} onBlur={close} onKeyDown={onKey}
        onChange={(e) => { onChange(e.target.value); setTyping(true); setOpen(true); setActive(0); }}
        role="combobox" aria-expanded={open && !exact} aria-controls={`${id}-list`} aria-autocomplete="list" />
      <Icon name="search" size={16} />
      {open && !exact && options.length > 0 && (
        <div className="picker-pop" onMouseDown={(e) => e.preventDefault()}>
          {filters && <div className="picker-filters">{filters.map(([l], i) => (
            <button type="button" key={l} className={`chip ${filter === i ? "on" : ""}`} onClick={() => { setFilter(i); setActive(0); }}>{l}</button>))}</div>}
          <div className="picker-list" id={`${id}-list`} role="listbox" ref={listRef}>
            {options.map((o, i) => (
              <div key={o.name + o.type} role="option" aria-selected={i === active} className={`opt ${i === active ? "active" : ""} ${o.custom ? "custom" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
                <span>{o.name}{o.abbr ? <span className="abbr"> · {o.abbr}</span> : null}</span><span className="type">{o.type}</span>
              </div>))}
          </div>
        </div>)}
    </div>
  );
}
