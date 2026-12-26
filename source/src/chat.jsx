// =====================================================================
//  Live messaging: one conversation per student, shared by the student,
//  their industry-based supervisor, their institution-based supervisor
//  (and the coordinator). New messages arrive instantly (Supabase Realtime,
//  or other browser tabs in demo mode), with unread counts, read ticks,
//  a pop-up, a sound, and a browser notification when the tab is hidden.
// =====================================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import DB from "./lib/db";
import { useApp } from "./context";

const ChatCtx = createContext(null);
export const useChat = () => useContext(ChatCtx);

const byTime = (a, z) => (a.created_at < z.created_at ? -1 : a.created_at > z.created_at ? 1 : 0);

// short, soft two-note chime (only plays after the user has interacted with the page)
let audio;
function chime() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime;
    [[880, 0], [1320, 0.12]].forEach(([f, d]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + 0.3);
    });
  } catch { /* sound not available */ }
}

export function ChatProvider({ children }) {
  const { me, name, toast, profiles, reloadProfiles } = useApp();
  const [students, setStudents] = useState([]);
  const [comments, setComments] = useState([]);
  const [reads, setReads] = useState([]);
  const [ready, setReady] = useState(false);
  const active = useRef(null); // the conversation currently open on screen
  const meId = me?.id, role = me?.role;

  // Conversations this person takes part in
  const threads = useMemo(() => {
    if (!meId) return [];
    if (role === "student") return [meId];
    if (role === "admin") return students.map((s) => s.id);
    return students.filter((s) => s.industry_supervisor_id === meId || s.school_supervisor_id === meId).map((s) => s.id);
  }, [students, meId, role]);
  const threadSet = useMemo(() => new Set(threads), [threads]);
  const threadsRef = useRef(threadSet); threadsRef.current = threadSet;

  const load = useCallback(async () => {
    if (!meId) return;
    try {
      const [st, cm, rd] = await Promise.all([DB.list("students"), DB.list("comments", {}, { col: "created_at" }), DB.list("message_reads").catch(() => [])]);
      setStudents(st); setComments(cm); setReads(rd); setReady(true);
    } catch (e) { console.error(e); }
  }, [meId]);

  useEffect(() => { setReady(false); setStudents([]); setComments([]); setReads([]); if (meId) load(); }, [meId, load]);

  // Someone new appeared (e.g. a supervisor who just joined): fetch their name
  const asked = useRef(new Set());
  useEffect(() => {
    if (!meId) return;
    const known = new Set(profiles.map((p) => p.id));
    const ids = [...students.flatMap((s) => [s.id, s.industry_supervisor_id, s.school_supervisor_id]), ...comments.map((c) => c.author_id)].filter(Boolean);
    const missing = ids.filter((id) => !known.has(id) && !asked.current.has(id));
    if (missing.length) { missing.forEach((id) => asked.current.add(id)); reloadProfiles(); }
  }, [students, comments, profiles, meId, reloadProfiles]);

  // Live updates
  useEffect(() => {
    if (!meId || !DB.subscribe) return;
    const offs = [
      DB.subscribe("comments", ({ eventType, new: n, old }) => {
        if (eventType === "DELETE") return setComments((c) => c.filter((x) => x.id !== old?.id));
        if (!n) return;
        setComments((c) => (c.some((x) => x.id === n.id) ? c.map((x) => (x.id === n.id ? n : x)) : [...c, n]));
        if (eventType === "INSERT" && n.author_id !== meId && threadsRef.current.has(n.student_id)) {
          const viewing = active.current === n.student_id && !document.hidden;
          if (!viewing) {
            const who = name(n.author_id), text = n.body.length > 70 ? n.body.slice(0, 70) + "…" : n.body;
            toast(`💬 ${who}: ${text}`);
            chime();
            if (document.hidden && "Notification" in window && Notification.permission === "granted") {
              try {
                const nt = new Notification(`${who} — SIMO`, { body: text, tag: "simo-" + n.student_id, icon: "/assets/logo-cover.png" });
                nt.onclick = () => { window.focus(); window.location.hash = role === "student" ? "#/messages" : `#/messages/${n.student_id}`; nt.close(); };
              } catch { /* notifications blocked */ }
            }
          }
        }
      }),
      DB.subscribe("message_reads", ({ new: n }) => {
        if (!n) return;
        setReads((r) => [...r.filter((x) => !(x.user_id === n.user_id && x.student_id === n.student_id)), n]);
      }),
      DB.subscribe("students", ({ new: n }) => {
        if (!n) return;
        setStudents((s) => (s.some((x) => x.id === n.id) ? s.map((x) => (x.id === n.id ? n : x)) : [...s, n]));
      }),
    ];
    return () => offs.forEach((f) => f && f());
  }, [meId, role, name, toast]);

  // Safety net: if the live connection drops, catch up every 20 seconds while the tab is open
  useEffect(() => {
    if (!meId || DB.mode === "demo") return;
    const t = setInterval(() => { if (!document.hidden) load(); }, 20000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [meId, load]);

  const messages = useCallback((sid) => comments.filter((c) => c.student_id === sid).sort(byTime), [comments]);
  const readAt = useCallback((uid, sid) => reads.find((r) => r.user_id === uid && r.student_id === sid)?.last_read_at || "", [reads]);
  const unread = useCallback((sid) => {
    const since = readAt(meId, sid);
    return comments.filter((c) => c.student_id === sid && c.author_id !== meId && c.created_at > since).length;
  }, [comments, readAt, meId]);
  const totalUnread = useMemo(() => threads.reduce((n, sid) => n + unread(sid), 0), [threads, unread]);
  const student = useCallback((sid) => students.find((s) => s.id === sid), [students]);
  // everyone in a conversation (student + assigned supervisors)
  const members = useCallback((sid) => {
    const s = students.find((x) => x.id === sid);
    return [sid, s?.industry_supervisor_id, s?.school_supervisor_id].filter(Boolean);
  }, [students]);
  // "read" = every other member of the conversation has opened it since the message was sent
  const status = useCallback((m) => {
    const others = members(m.student_id).filter((u) => u !== m.author_id);
    if (!others.length) return "sent";
    const seen = others.filter((u) => readAt(u, m.student_id) >= m.created_at).length;
    return seen === others.length ? "read" : seen ? "partly" : "sent";
  }, [members, readAt]);

  const markRead = useCallback(async (sid) => {
    if (!meId || !sid) return;
    const ms = comments.filter((c) => c.student_id === sid);
    const latest = ms.reduce((t, c) => (c.created_at > t ? c.created_at : t), "");
    const mine = readAt(meId, sid);
    if (mine && mine >= latest) return; // nothing new
    const now = new Date().toISOString();
    const row = { user_id: meId, student_id: sid, last_read_at: latest > now ? latest : now };
    setReads((r) => [...r.filter((x) => !(x.user_id === meId && x.student_id === sid)), row]);
    try { await DB.upsert("message_reads", row, "user_id,student_id"); } catch (e) { console.error(e); }
  }, [comments, readAt, meId]);

  const send = useCallback(async (sid, body) => {
    const row = await DB.insert("comments", { student_id: sid, author_id: meId, body: body.trim() });
    setComments((c) => (c.some((x) => x.id === row.id) ? c : [...c, row]));
    return row;
  }, [meId]);

  const setActive = useCallback((sid) => { active.current = sid; }, []);

  // Unread count in the browser tab title, e.g. "(2) SIMO"
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = totalUnread ? `(${totalUnread}) ${base}` : base;
  }, [totalUnread]);

  const value = { ready, threads, students, student, members, messages, unread, totalUnread, status, markRead, send, setActive, reload: load };
  return <ChatCtx.Provider value={value}>{children}</ChatCtx.Provider>;
}
