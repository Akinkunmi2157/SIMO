// Searchable list of Nigerian universities and polytechnics (federal, state,
// private, open & distance learning). Students can also type a name that is not listed.
import { useMemo, useRef, useState } from "react";
import INSTITUTIONS from "../lib/institutions";

const FILTERS = [
  ["all", "All"],
  ["uni", "Universities"],
  ["poly", "Polytechnics"],
  ["odl", "Open & online"],
];
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const ROWS = INSTITUTIONS.map(([name, type, abbr = ""]) => ({ name, type, abbr, key: norm(`${name} ${abbr} ${type}`) }));
const kindOf = (t) => (t.includes("Polytechnic") ? "poly" : t.includes("Open") ? "odl" : "uni");

export default function InstitutionPicker({ value, onChange, required, id = "institution" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null); // null = not typing, show the saved value
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(0);
  const listRef = useRef();
  const text = query ?? value ?? "";

  const matches = useMemo(() => {
    const words = norm(query ?? "").split(" ").filter(Boolean);
    return ROWS.filter((r) => (filter === "all" || kindOf(r.type) === filter) && words.every((w) => r.key.includes(w))).slice(0, 80);
  }, [query, filter]);
  const typed = (query ?? "").trim();
  const exact = matches.some((m) => norm(m.name) === norm(typed));
  const options = [...matches.map((m) => ({ ...m })), ...(typed && !exact ? [{ name: typed, type: "Not on the list — use what I typed", custom: true }] : [])];

  const choose = (opt) => { onChange(opt.name); setQuery(null); setOpen(false); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); scroll(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); scroll(-1); }
    else if (e.key === "Enter" && open && options[active]) { e.preventDefault(); choose(options[active]); }
    else if (e.key === "Escape") { setOpen(false); setQuery(null); }
  };
  const scroll = () => requestAnimationFrame(() => listRef.current?.querySelector(".opt.active")?.scrollIntoView({ block: "nearest" }));

  return (
    <div className="picker">
      <input id={id} name="institution" autoComplete="off" required={required} value={text}
        placeholder="Search e.g. UNILAG, Miva, Yaba College of Technology, Federal Polytechnic…"
        onFocus={() => { setOpen(true); setActive(0); }}
        onBlur={() => setTimeout(() => { setOpen(false); if (query !== null && query.trim() !== (value || "")) { onChange(query.trim()); } setQuery(null); }, 150)}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={onKey} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} />
      {open && (
        <div className="picker-pop">
          <div className="picker-filters">
            {FILTERS.map(([k, l]) => (
              <button type="button" key={k} className={`chip ${filter === k ? "on" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { setFilter(k); setActive(0); }}>{l}</button>
            ))}
            <span className="muted small" style={{ marginLeft: "auto" }}>{ROWS.length} institutions</span>
          </div>
          <div className="picker-list" id={`${id}-list`} role="listbox" ref={listRef}>
            {options.length ? options.map((o, i) => (
              <div key={o.name + i} role="option" aria-selected={i === active} className={`opt ${i === active ? "active" : ""} ${o.custom ? "custom" : ""}`}
                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
                <span>{o.name}{o.abbr ? <span className="abbr"> · {o.abbr}</span> : null}</span>
                <span className="type">{o.type}</span>
              </div>)) : <div className="opt muted">No match. Keep typing to use your own name.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
