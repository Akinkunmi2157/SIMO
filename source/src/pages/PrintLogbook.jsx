// The finished logbook, laid out on A4 pages for printing or saving as PDF
import { useLayoutEffect, useRef, useState } from "react";
import { useApp, useLogbook } from "../context";
import { defaultWorkDays, isMiva } from "../lib/logic";
import { Loading } from "../components/ui";
import Logbook from "../reports/LogbookTemplate";

const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* storage unavailable */ } return null; };

export default function PrintLogbook() {
  const { me, myStudent: s, profiles } = useApp();
  const [data] = useLogbook(me.id);
  const [tpl, setTpl] = useState(() => remember("simo_tpl_" + me.id) || (isMiva(s) ? "miva" : "standard"));
  const [days, setDays] = useState(() => Number(remember("simo_days_" + me.id)) || null);
  const box = useRef();
  // Pages longer than one A4 sheet may flow onto a second sheet when printed
  useLayoutEffect(() => {
    const lim = (297 * 96) / 25.4 + 1;
    box.current?.querySelectorAll(".pg").forEach((pg) => { pg.classList.remove("tall"); pg.classList.toggle("tall", pg.offsetHeight > lim); });
  });
  if (!data) return <Loading />;
  const b = { ...data, student: s, profile: me, industry: profiles.find((p) => p.id === s.industry_supervisor_id), school: profiles.find((p) => p.id === s.school_supervisor_id) };
  const work = days || (tpl === "miva" ? 6 : defaultWorkDays(b));
  return (
    <div ref={box}>
      <div className="report-toolbar row">
        <h1 style={{ margin: 0 }}>Print logbook</h1><span className="spacer" />
        <select aria-label="Template" style={{ width: "auto" }} value={tpl} onChange={(e) => { setTpl(e.target.value); remember("simo_tpl_" + me.id, e.target.value); }}>
          <option value="miva">Miva logbook</option><option value="standard">Standard logbook</option></select>
        <select aria-label="Working days" style={{ width: "auto" }} value={work} onChange={(e) => { setDays(Number(e.target.value)); remember("simo_days_" + me.id, e.target.value); }}>
          <option value={5}>Monday – Friday</option><option value={6}>Monday – Saturday</option></select>
        <button className="btn primary" onClick={() => window.print()}>Print / save as PDF</button>
      </div>
      <p className="muted small no-print">In the print window choose A4, no margins, and turn on background graphics.</p>
      <Logbook b={b} miva={tpl === "miva"} workDays={work} />
    </div>
  );
}
