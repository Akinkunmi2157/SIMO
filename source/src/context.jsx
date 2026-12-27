// App-wide state: the signed-in user, the people they share a logbook with, messages, and the logbook data
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import DB from "./lib/db";
import { smooth } from "./lib/smooth";
import { missingSetup } from "./lib/onboarding";

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = loading, null = signed out
  const [failed, setFailed] = useState(false); // could not reach the server while opening
  const [profiles, setProfiles] = useState([]);
  const [myStudent, setMyStudent] = useState(null); // the signed-in student's record
  const [recovery, setRecovery] = useState(false); // true after entering a correct password-reset code
  const [toastMsg, setToast] = useState(null);
  const timer = useRef();
  const cache = useRef({}); // what the dashboards showed last, so they open without a loading screen

  const toast = useCallback((msg, err = false) => {
    setToast({ msg, err });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Run an async action; show an error message if it fails, or okMsg if it succeeds
  const safe = useCallback(async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) {
      toast(e.message || "Something went wrong", true);
      const err = e instanceof Error ? e : new Error(String(e)); err.shown = true; throw err;
    }
  }, [toast]);

  // Loading and showing are separate, so a screen change starts only when its data is ready
  const load = useCallback(async () => {
    const p = await DB.session();
    if (!p) return { p: null };
    const student = p.role === "student", mine = { student_id: p.id };
    const early = (work) => work.catch(() => null); // only a head start: the page loads it again
    const [profiles, record, logs, pages, students, unsigned] = await Promise.all([
      DB.list("profiles", {}, { col: "full_name" }),
      student ? DB.get("students", p.id) : null,
      student ? early(DB.list("log_entries", mine, { col: "entry_date" })) : null,
      student ? early(DB.list("logbook_pages", mine, { col: "period_start" })) : null,
      student ? null : early(DB.myStudents()), student ? null : early(DB.unsignedPages()),
    ]);
    return { p, profiles, student: student ? record || { id: p.id } : null, logbook: logs && pages && { logs, pages }, students, unsigned };
  }, []);
  const commit = useCallback((d) => {
    cache.current = d.p ? { logbook: d.logbook, students: d.students, unsigned: d.unsigned } : {};
    if (d.p) { setProfiles(d.profiles); setMyStudent(d.student); }
    setMe(d.p); setFailed(false);
  }, []);
  const refresh = useCallback(async () => {
    try { commit(await load()); } catch (e) { console.error(e); setFailed(true); }
  }, [load, commit]);
  // Show loaded data as a new screen, with the smooth change
  const enter = useCallback((d) => {
    const setup = d.p && missingSetup(d.p, d.student).length > 0;
    smooth(() => { commit(d); window.scrollTo(0, 0); }, setup ? "enter" : "home");
  }, [commit]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => DB.onAuth((event) => {
    if (event === "PASSWORD_RECOVERY") setRecovery(true);
    if (event === "SIGNED_OUT") refresh();
  }), [refresh]);
  // A supervisor accepted an invitation, or a student added this supervisor
  const myId = me?.id;
  useEffect(() => (myId ? DB.subscribe("students", () => refresh()) : undefined), [myId, refresh]);

  const name = useCallback((id) => { const p = profiles.find((x) => x.id === id); return p ? p.full_name || p.email : "Not added yet"; }, [profiles]);
  const value = { me, failed, profiles, myStudent, refresh, load, enter, cache, name, toast, safe, recovery, setRecovery };
  return (
    <AppCtx.Provider value={value}>
      {children}
      <div id="toast" role="status" aria-live="polite" className={toastMsg ? "show" + (toastMsg.err ? " err" : "") : ""}>{toastMsg?.msg}</div>
    </AppCtx.Provider>
  );
}

// Logbook entries and pages this person may see (the database decides which).
// Students: their own. Supervisors: what that student has sent them.
// The dashboard passes dashboard = true to open at once with what was last loaded, then update.
export function useLogbook(sid, dashboard = false) {
  const { cache } = useApp();
  const [data, setData] = useState(() => (dashboard && cache.current.logbook) || null);
  const [n, setN] = useState(0);
  const reload = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => {
    let alive = true;
    const match = { student_id: sid };
    Promise.all([DB.list("log_entries", match, { col: "entry_date" }), DB.list("logbook_pages", match, { col: "period_start" })])
      .then(([logs, pages]) => { if (dashboard) cache.current.logbook = { logs, pages }; if (alive) setData({ logs, pages }); })
      .catch((e) => { console.error(e); if (alive) setData((d) => d || { logs: [], pages: [], failed: true }); });
    return () => { alive = false; };
  }, [sid, n, dashboard, cache]);
  // Live: refresh when a page is sent or signed, and when the user comes back to this tab
  useEffect(() => {
    const off = DB.subscribe("logbook_pages", reload);
    window.addEventListener("focus", reload);
    return () => { off(); window.removeEventListener("focus", reload); };
  }, [reload]);
  return [data, reload];
}
