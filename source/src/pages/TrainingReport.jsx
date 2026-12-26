// Training Report page: choose a template, then print to PDF or download
import { useLayoutEffect, useRef, useState } from "react";
import { useBundle } from "../context";
import { defaultWorkDays, download, exportLogCSV } from "../lib/logic";
import { Loading } from "../components/ui";
import MivaLogbook from "../reports/MivaLogbook";
import StandardReport from "../reports/StandardReport";

const TEMPLATES = {
  miva: { label: "MIVA Field Practicum Logbook", note: "Official MIVA Open University logbook layout (SIWES I & II)." },
  standard: { label: "Standard SIWES Report (any institution)", note: "Plain report with no university name, for students of any university or polytechnic." },
};

export default function TrainingReport({ sid, bundle }) {
  const [own] = useBundle(sid);
  const b = bundle || own;
  const [choice, setChoice] = useState(() => { try { return localStorage.getItem("siwes_tpl_" + sid); } catch { return null; } });
  const [daysChoice, setDaysChoice] = useState(() => { try { return Number(localStorage.getItem("siwes_days_" + sid)) || null; } catch { return null; } });
  const box = useRef();

  // Pages longer than one A4 sheet may flow onto a second sheet when printed
  useLayoutEffect(() => {
    if (!box.current) return;
    const lim = (297 * 96) / 25.4 + 1;
    box.current.querySelectorAll(".lb .pg").forEach((pg) => pg.classList.toggle("tall", pg.offsetHeight > lim));
  });

  if (!b) return <Loading />;
  const tpl = choice || (/miva/i.test(b.student.institution || "") ? "miva" : "standard");
  const workDays = daysChoice || (tpl === "miva" ? 6 : defaultWorkDays(b));
  const pickDays = (n) => { setDaysChoice(n); try { localStorage.setItem("siwes_days_" + sid, n); } catch { /* storage unavailable */ } };
  const pick = (t) => { setChoice(t); try { localStorage.setItem("siwes_tpl_" + sid, t); } catch { /* storage unavailable */ } };

  const downloadWord = () => {
    // Collect the report styles from the page's stylesheets
    let rules = "";
    for (const sheet of document.styleSheets) {
      try { for (const r of sheet.cssRules) if (r.selectorText && r.selectorText.startsWith(".report")) rules += r.cssText + "\n"; } catch { /* cross-origin sheet */ }
    }
    const html = `<html><head><meta charset="utf-8"><style>${rules} .report{border:0;box-shadow:none}</style></head><body>${box.current.querySelector("#report").outerHTML}</body></html>`;
    download(`SIWES-report-${(b.student.matric_no || b.profile.full_name).replace(/[^\w]+/g, "_")}.doc`, html, "application/msword");
  };

  return (
    <div ref={box}>
      <div className="report-toolbar row">
        <h1 style={{ margin: 0 }}>Training Report</h1>
        <select id="tpl" style={{ width: "auto" }} value={tpl} onChange={(e) => pick(e.target.value)}>
          {Object.entries(TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
        </select>
        <select id="days" style={{ width: "auto" }} value={workDays} onChange={(e) => pickDays(Number(e.target.value))} title="Working days printed for each week">
          <option value={5}>Week: Monday – Friday</option><option value={6}>Week: Monday – Saturday</option>
        </select>
        <span className="spacer" />
        <button className="btn primary" id="pdf" onClick={() => window.print()}>Download PDF / Print</button>
        {tpl === "standard" && <button className="btn" id="doc" onClick={downloadWord}>Download Word (.doc)</button>}
        <button className="btn" id="csv" onClick={() => exportLogCSV(b)}>Logbook CSV</button>
      </div>
      <p className="muted small no-print">{TEMPLATES[tpl].note} For PDF: click "Download PDF / Print", choose <b>Save as PDF</b>, paper <b>A4</b>, margins <b>None</b>{tpl === "miva" && <>, and tick <b>Background graphics</b></>}.</p>
      {tpl === "miva" ? <MivaLogbook b={b} workDays={workDays} /> : <StandardReport b={b} workDays={workDays} />}
    </div>
  );
}
