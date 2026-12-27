// App-wide state: the signed-in user, the people they share a logbook with, messages, and the logbook data
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import DB from "./lib/db";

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

  const refresh = useCallback(async () => {
    try {
      const p = await DB.session();
      if (p) {
        setProfiles(await DB.list("profiles", {}, { col: "full_name" }));
        setMyStudent(p.role === "student" ? (await DB.get("students", p.id)) || { id: p.id } : null);
      }
      setMe(p); setFailed(false);
    } catch (e) { console.error(e); setFailed(true); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => DB.onAuth((event) => {
    if (event === "PASSWORD_RECOVERY") setRecovery(true);
    if (event === "SIGNED_OUT") refresh();
  }), [refresh]);
  // A supervisor accepted an invitation, or a student added this supervisor
  const myId = me?.id;
  useEffect(() => (myId ? DB.subscribe("students", () => refresh()) : undefined), [myId, refresh]);

  const name = useCallback((id) => { const p = profiles.find((x) => x.id === id); return p ? p.full_name || p.email : "Not added yet"; }, [profiles]);
  const value = { me, failed, profiles, myStudent, refresh, name, toast, safe, recovery, setRecovery };
  return (
    <AppCtx.Provider value={value}>
      {children}
      <div id="toast" role="status" aria-live="polite" className={toastMsg ? "show" + (toastMsg.err ? " err" : "") : ""}>{toastMsg?.msg}</div>
    </AppCtx.Provider>
  );
}

// Logbook entries and pages this person may see (the database decides which).
// Students: their own. Supervisors: only what has been sent to them.
export function useLogbook(sid) {
  const [data, setData] = useState(null);
  const [n, setN] = useState(0);
  const reload = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => {
    let alive = true;
    const match = sid ? { student_id: sid } : {};
    Promise.all([DB.list("log_entries", match, { col: "entry_date" }), DB.list("logbook_pages", match, { col: "period_start" })])
      .then(([logs, pages]) => { if (alive) setData({ logs, pages }); })
      .catch((e) => { console.error(e); if (alive) setData((d) => d || { logs: [], pages: [], failed: true }); });
    return () => { alive = false; };
  }, [sid, n]);
  // Live: refresh when a page is sent or signed, and when the user comes back to this tab
  useEffect(() => {
    const off = DB.subscribe("logbook_pages", reload);
    window.addEventListener("focus", reload);
    return () => { off(); window.removeEventListener("focus", reload); };
  }, [reload]);
  return [data, reload];
}
