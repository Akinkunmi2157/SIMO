// The student's logbook: write each day, then give both supervisors access to a day, week or month
import { useState } from "react";
import DB from "../lib/db";
import { useApp, useLogbook } from "../context";
import { DAY_NAMES, addDays, covers, findPage, fmt, fmtDay, fullySigned, isMiva, iso, monthName, monthStart, sentPageFor, today, weekMonday, weekOf } from "../lib/logic";
import Icon from "../components/Icon";
import Signers, { PageStatus } from "../components/Signers";
import { Empty, Loading, Modal, PageHeader } from "../components/ui";

function EntryModal({ day, entry, onClose, onSaved }) {
  const { me, myStudent: s, safe } = useApp();
  const [text, setText] = useState(entry?.activities || "");
  const [absent, setAbsent] = useState(Boolean(entry?.absent));
  const [busy, setBusy] = useState(false);
  const run = async (work, msg) => { setBusy(true); try { await safe(work, msg); onSaved(); } catch { /* shown */ } finally { setBusy(false); } };
  const save = (e) => {
    e.preventDefault();
    const row = { entry_date: day, week_no: weekOf(s, day), absent, activities: text.trim() };
    run(() => (entry ? DB.update("log_entries", entry.id, row) : DB.insert("log_entries", { ...row, student_id: me.id })), "Saved");
  };
  return (
    <Modal onClose={onClose} label="Logbook entry">
      <form onSubmit={save}>
        <h2>{fmt(day, { weekday: "long", day: "numeric", month: "long" })}</h2>
        <label className="check"><input type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} /> I was absent</label>
        <label htmlFor="entry-text">{absent ? "Reason for absence" : "Description of work done"}</label>
        <textarea id="entry-text" autoFocus required rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row modal-actions">
          <button className="btn primary" disabled={busy || !text.trim()}>Save</button><button type="button" className="btn" onClick={onClose}>Cancel</button><span className="spacer" />
          {entry && <button type="button" className="btn bad" disabled={busy} onClick={() => window.confirm("Delete this entry?") && run(() => DB.remove("log_entries", entry.id), "Deleted")}>Delete</button>}
        </div>
      </form>
    </Modal>
  );
}

// Give access / take back, plus who has signed
function Access({ kind, start, page, canSend, before, label, warn = "", reload }) {
  const { myStudent: s, name, safe, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const people = [s.industry_supervisor_id, s.school_supervisor_id].filter(Boolean).map(name);
  const run = async (work, msg) => { setBusy(true); try { await safe(work, msg); } catch { /* shown */ } finally { setBusy(false); reload(); } };
  if (page?.status === "sent") return (
    <div className="access">
      <Signers p={page} />
      {!page.industry_signed_at && !page.school_signed_at && <button className="btn sm" disabled={busy} onClick={() => run(() => DB.rpc("take_back_page", { page_id: page.id }), "Taken back. You can edit it again.")}>Take back to edit</button>}
    </div>);
  const send = () => {
    if (!people.length) return toast("Send your supervisors their links first. They are on your dashboard.", true);
    if (!window.confirm(`Give ${people.join(" and ")} access to ${label}? ${warn}You won't be able to edit it unless you take it back before anyone signs.`)) return;
    run(async () => { if (before) await before(); await DB.rpc("send_page", { kind, period_start: start }); }, "Sent. Your supervisors can now sign it.");
  };
  return (
    <div className="access">
      {page?.status === "returned" && <div className="feedback bad"><b>{page.returned_by} asked for a correction:</b> <span className="pre">{page.return_note}</span></div>}
      <button className={`btn ${kind === "day" ? "sm" : "primary"}`} disabled={busy || !canSend} onClick={send}><Icon name="send" size={15} /> Give supervisors access</button>
    </div>);
}

function Week({ w, b, reload, daily, open, onEdit }) {
  const { myStudent: s, safe } = useApp();
  const mon = weekMonday(s, w), start = iso(mon), end = iso(addDays(mon, 6)), now = iso(today());
  const page = findPage(b.pages, "week", start), sent = page?.status === "sent";
  const [v, setV] = useState({ summary: page?.summary || "", dept_section: page?.dept_section || "", project: page?.project || "" });
  const [dirty, setDirty] = useState(false);
  const logs = b.logs.filter((l) => l.entry_date >= start && l.entry_date <= end);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => iso(addDays(mon, i))).filter((d, i) => d >= s.start_date && d <= s.end_date && (i < 6 || logs.some((l) => l.entry_date === d)));
  const blank = days.slice(0, 5).some((d) => !logs.some((l) => l.entry_date === d));
  const save = async () => { await DB.rpc("save_page", { kind: "week", period_start: start, ...v }); setDirty(false); };
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); setDirty(true); };
  const dayPages = days.map((d) => findPage(b.pages, "day", d)).filter((p) => p?.status === "sent");
  return (
    <details className="card week" open={open}>
      <summary><span><b>Week {w}</b><small>{fmt(start, { day: "numeric", month: "short" })} – {fmt(end)} · {logs.length} day{logs.length === 1 ? "" : "s"} written</small></span>
        {page && page.status !== "draft" ? <PageStatus p={page} /> : dayPages.length ? <span className="pill pending">{dayPages.filter(fullySigned).length} of {dayPages.length} days signed</span> : <PageStatus />}</summary>
      <div className="days">
        {days.map((d) => {
          const l = logs.find((x) => x.entry_date === d), dp = findPage(b.pages, "day", d), locked = sentPageFor(b.pages, d), inWeek = sent && covers(page, d);
          return (
            <div key={d} className="day">
              <div className="day-name"><b>{DAY_NAMES[(new Date(d + "T12:00").getDay() + 6) % 7].toLowerCase()}</b><small>{fmt(d, { day: "numeric", month: "short" })}</small></div>
              <div className="day-text">
                {l ? <span className="pre">{l.absent && <b>Absent: </b>}{l.activities}</span> : <span className="muted">{d > now ? "Not yet" : "Nothing written"}</span>}
                {!inWeek && ((l && (daily || sent)) || dp?.status === "sent" || dp?.status === "returned") && <Access kind="day" start={d} page={dp} canSend={!!l} label={fmtDay(d)} reload={reload} />}
              </div>
              {!locked && d <= now && <button className={`btn sm ${l ? "" : "primary"}`} onClick={() => onEdit(d, l)} aria-label={`${l ? "Edit" : "Write"} ${fmtDay(d)}`}>{l ? "Edit" : "Write"}</button>}
              {locked && <span className="lock" title="Your supervisors have this day"><Icon name="lock" size={15} /></span>}
            </div>);
        })}
      </div>
      <div className="week-notes">
        {sent ? <>{v.summary && <p className="pre"><b>General description: </b>{page.summary}</p>}{page.dept_section && <p><b>Department / section: </b>{page.dept_section}</p>}{page.project && <p><b>Project / job: </b>{page.project}</p>}</> : <>
          <label htmlFor={`sum${w}`}>General description of the week's work <span className="muted">(optional)</span></label>
          <textarea id={`sum${w}`} rows={3} value={v.summary} onChange={set("summary")} />
          <div className="form-grid"><div><label htmlFor={`dep${w}`}>Department / section</label><input id={`dep${w}`} value={v.dept_section} onChange={set("dept_section")} /></div>
            <div><label htmlFor={`pro${w}`}>Project / job for the week</label><input id={`pro${w}`} value={v.project} onChange={set("project")} /></div></div>
          {dirty && <button className="btn sm" style={{ marginTop: ".7rem" }} onClick={async () => { await safe(save, "Saved"); reload(); }}>Save week notes</button>}</>}
      </div>
      {(!daily || sent || page?.status === "returned") && <Access kind="week" start={start} page={page} canSend={logs.length > 0} before={dirty ? save : null} label={`week ${w}`} warn={blank ? `Only the ${logs.length} day${logs.length === 1 ? "" : "s"} you have written will be sent. You can still write the other days and send each one after. ` : ""} reload={reload} />}
      {!daily && !sent && logs.length > 0 && now < iso(addDays(mon, 4)) && <p className="small muted" style={{ margin: ".5rem 0 0" }}>This week isn't over yet. It's best to send it once, after your last working day.</p>}
    </details>
  );
}

function Month({ start, b, reload, open }) {
  const { safe } = useApp();
  const page = findPage(b.pages, "month", start), sent = page?.status === "sent";
  const [summary, setSummary] = useState(page?.summary || "");
  const save = () => DB.rpc("save_page", { kind: "month", period_start: start, summary });
  return (
    <details className="card week" open={open}>
      <summary><span><b>{monthName(start)}</b></span><PageStatus p={page} /></summary>
      {sent ? <p className="pre">{page.summary}</p> : <><label htmlFor={`m${start}`}>Monthly summary of activities</label><textarea id={`m${start}`} rows={8} value={summary} onChange={(e) => setSummary(e.target.value)} />
        <button className="btn sm" style={{ margin: ".7rem 0" }} disabled={summary === (page?.summary || "")} onClick={async () => { await safe(save, "Saved"); reload(); }}>Save</button></>}
      <Access kind="month" start={start} page={page} canSend={Boolean(summary.trim())} before={save} label={`the ${monthName(start)} summary`} reload={reload} />
    </details>
  );
}

export default function Logbook() {
  const { me, myStudent: s, safe, refresh } = useApp();
  const [b, reload] = useLogbook(me.id);
  const [edit, setEdit] = useState(null);
  const [tab, setTab] = useState("weeks");
  if (!b) return <Loading />;
  const now = iso(today()), upto = now < s.end_date ? now : s.end_date;
  if (now < s.start_date) return <><PageHeader title="My logbook" /><Empty icon="book" title={`Your training starts on ${fmt(s.start_date)}`}>You can start writing that day.</Empty></>;
  const daily = s.sign_mode === "daily";
  const weeks = Array.from({ length: weekOf(s, upto) }, (_, i) => i + 1).reverse();
  const months = []; for (let m = monthStart(s.start_date); m <= upto; m = monthStart(addDays(m + "T12:00", 32))) months.unshift(m);
  const mode = async (sign_mode) => { await safe(() => DB.update("students", me.id, { sign_mode })); refresh(); };
  return (
    <>
      <PageHeader title="My logbook" subtitle="Only you can see what you write until you give your supervisors access." />
      <div className="row logbar">
        {isMiva(s) && <div className="seg" role="group" aria-label="Section"><button className={tab === "weeks" ? "on" : ""} aria-pressed={tab === "weeks"} onClick={() => setTab("weeks")}>Days and weeks</button><button className={tab === "months" ? "on" : ""} aria-pressed={tab === "months"} onClick={() => setTab("months")}>Monthly summary</button></div>}
        <span className="spacer" />
        {tab === "weeks" && <span className="signmode"><span className="small muted">Supervisors sign</span><div className="seg" role="group" aria-label="Supervisors sign"><button className={daily ? "on" : ""} aria-pressed={daily} onClick={() => mode("daily")}>Daily</button><button className={daily ? "" : "on"} aria-pressed={!daily} onClick={() => mode("weekly")}>Weekly</button></div></span>}
      </div>
      <div className="stack">
        {tab === "months" && isMiva(s) ? months.map((m, i) => <Month key={m} start={m} b={b} reload={reload} open={i === 0} />)
          : weeks.map((w, i) => <Week key={w} w={w} b={b} reload={reload} daily={daily} open={i === 0} onEdit={(day, entry) => setEdit({ day, entry })} />)}
      </div>
      {edit && <EntryModal {...edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}
