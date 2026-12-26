// App-wide state: the signed-in user, all profiles, toasts, and data loading helpers
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import DB from "./lib/db";
import { weekOf } from "./lib/logic";

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = loading, null = signed out
  const [profiles, setProfiles] = useState([]);
  const [myStudent, setMyStudent] = useState(null); // the signed-in student's placement record
  const [recovery, setRecovery] = useState(false); // true after clicking a password-reset email link
  const [toastMsg, setToast] = useState(null);
  const timer = useRef();

  const toast = useCallback((msg, err = false) => {
    setToast({ msg, err });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Run an async action; show an error toast if it fails, or okMsg if it succeeds
  const safe = useCallback(async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) {
      toast(e.message || "Something went wrong", true);
      // Stop the caller's next steps, but mark the error as already shown to the user
      const err = e instanceof Error ? e : new Error(String(e)); err.shown = true; throw err;
    }
  }, [toast]);

  const refresh = useCallback(async () => {
    const p = await DB.session();
    if (p) {
      setProfiles(await DB.list("profiles", {}, { col: "full_name" }));
      setMyStudent(p.role === "student" ? (await DB.get("students", p.id)) || { id: p.id } : null);
    }
    setMe(p);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  // fetch names again (e.g. a supervisor who just joined through an invite link)
  const reloadProfiles = useCallback(async () => { try { setProfiles(await DB.list("profiles", {}, { col: "full_name" })); } catch { /* keep the old list */ } }, []);
  useEffect(() => DB.onAuth((event) => {
    if (event === "PASSWORD_RECOVERY") setRecovery(true);
    if (event === "SIGNED_OUT") refresh();
  }), [refresh]);

  const prof = useCallback((id) => profiles.find((p) => p.id === id), [profiles]);
  const name = useCallback((id) => { const p = profiles.find((x) => x.id === id); return p ? p.full_name || p.email : "Not assigned"; }, [profiles]);

  const studentInst = myStudent?.institution || "";
  const value = { me, profiles, myStudent, studentInst, refresh, reloadProfiles, prof, name, toast, safe, recovery, setRecovery };
  return (
    <AppCtx.Provider value={value}>
      {children}
      <div id="toast" role="status" aria-live="polite" className={toastMsg ? "show" + (toastMsg.err ? " err" : "") : ""}>{toastMsg?.msg}</div>
    </AppCtx.Provider>
  );
}

// Load everything about one student. Returns [bundle, reload].
export function useBundle(sid) {
  const { prof } = useApp();
  const [b, setB] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      const [student, logs, reports, evals, comments, assess] = await Promise.all([
        DB.get("students", sid),
        DB.list("log_entries", { student_id: sid }, { col: "entry_date" }),
        DB.list("reports", { student_id: sid }, { col: "period_no" }),
        DB.list("evaluations", { student_id: sid }),
        DB.list("comments", { student_id: sid }, { col: "created_at" }),
        DB.list("assessments", { student_id: sid }),
      ]);
      // week numbers follow calendar weeks (Mon–Sun); recompute so older entries line up too
      const wk = student?.start_date ? logs.map((l) => ({ ...l, week_no: weekOf(student, l.entry_date) })) : logs;
      if (alive) setB({ profile: prof(sid) || { id: sid, full_name: "Student" }, student: student || { id: sid }, logs: wk, reports, evals, comments, assessment: assess[0] || null });
    })().catch((e) => console.error(e));
    return () => { alive = false; };
  }, [sid, n, prof]);
  return [b, () => setN((x) => x + 1)];
}

// Generic async loader: const [data, reload] = useLoad(() => DB.list(...), [deps])
export function useLoad(fn, deps) {
  const [data, setData] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    fn().then((d) => alive && setData(d)).catch((e) => console.error(e));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return [data, () => setN((x) => x + 1)];
}
