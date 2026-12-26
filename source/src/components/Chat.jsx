// WhatsApp-style conversation view, used on the Messages page and in a student's file
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../context";
import { useChat } from "../chat";
import { ROLE, initials } from "../lib/logic";
import * as R from "../lib/rules";
import Icon from "./Icon";

const ROLE_SHORT = { student: "Student", industry_supervisor: "Industry supervisor", school_supervisor: "Institution supervisor", admin: "Coordinator" };
const time = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function dayLabel(iso) {
  const d = new Date(iso), t = new Date();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: d > new Date(t - 6 * 864e5) ? "long" : undefined, day: "numeric", month: "long", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
}

export function Ticks({ s }) {
  if (s === "read") return <span className="ticks read" title="Read by everyone">✓✓</span>;
  if (s === "partly") return <span className="ticks" title="Read by some">✓✓</span>;
  return <span className="ticks" title="Sent">✓</span>;
}

export function Avatar({ id, photo, size = 38 }) {
  const { name } = useApp();
  return <span className="avatar chat-av" style={{ width: size, height: size, fontSize: size * 0.36 }}>{photo ? <img src={photo} alt="" /> : initials(name(id))}</span>;
}

// Ask the browser for permission to show notifications (must come from a click)
export function NotifyPrompt() {
  const [perm, setPerm] = useState(() => ("Notification" in window ? Notification.permission : "unsupported"));
  if (perm !== "default") return null;
  return (
    <div className="notify-bar">
      <Icon name="chat" size={16} /> Get notified of new messages even when SIMO is in another tab.
      <button className="btn sm primary" id="notifyOn" onClick={async () => setPerm(await Notification.requestPermission())}>Turn on notifications</button>
    </div>
  );
}

export default function ChatThread({ sid, onBack, height }) {
  const { me, name, prof } = useApp();
  const chat = useChat();
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef(), input = useRef(), stick = useRef(true);
  const msgs = chat.messages(sid);
  const members = chat.members(sid);
  const st = chat.student(sid);
  const isStudent = me.role === "student";

  // This conversation is on screen: mark it read, and keep marking as messages arrive
  useEffect(() => {
    chat.setActive(sid);
    const mark = () => { if (!document.hidden) chat.markRead(sid); };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => { chat.setActive(null); document.removeEventListener("visibilitychange", mark); };
  }, [sid, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stay scrolled to the newest message (unless the reader scrolled up)
  useLayoutEffect(() => { if (box.current && stick.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs.length, sid]);
  useEffect(() => { stick.current = true; }, [sid]);
  const onScroll = () => { const b = box.current; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; };

  const send = async (e) => {
    e?.preventDefault();
    const m = R.message(body);
    if (m) { setErr(m); return; }
    setBusy(true); setErr("");
    try { stick.current = true; await chat.send(sid, body); setBody(""); input.current?.focus(); }
    catch (x) { setErr(x.message || "Message not sent. Check your connection and try again."); }
    finally { setBusy(false); }
  };
  const onKey = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } };
  // grow the text box with its content (up to 6 lines)
  useLayoutEffect(() => { const t = input.current; if (t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 140) + "px"; } }, [body]);

  const others = members.filter((u) => u !== me.id);
  const title = isStudent ? "My supervisors" : name(sid);
  const subtitle = isStudent
    ? (others.length ? others.map((u) => `${name(u)} (${ROLE_SHORT[prof(u)?.role] || ""})`).join(" · ") : "No supervisor linked yet — invite them from Placement & Bio-data")
    : ["Student", ...others.filter((u) => u !== sid).map((u) => name(u))].join(" · ");

  let lastDay = "", lastAuthor = "";
  return (
    <div className="chat" style={height ? { height } : undefined}>
      <div className="chat-head">
        {onBack && <button className="btn sm chat-back" onClick={onBack} aria-label="Back to chats"><Icon name="back" size={16} /></button>}
        {isStudent ? <span className="avatar chat-av group"><Icon name="users" size={18} /></span> : <Avatar id={sid} photo={st?.photo} />}
        <div className="chat-title"><b>{title}</b><small>{subtitle}</small></div>
      </div>
      <div className="chat-body" ref={box} onScroll={onScroll} id="thread">
        {!msgs.length && (
          <div className="chat-empty">
            <Icon name="chat" size={28} />
            <p>No messages yet.</p>
            <small>{isStudent ? "Say hello to your supervisors — they'll see it straight away." : `Start the conversation with ${name(sid).split(" ")[0]}.`}</small>
          </div>)}
        {msgs.map((m) => {
          const day = dayLabel(m.created_at), mine = m.author_id === me.id;
          const showDay = day !== lastDay; lastDay = day;
          const showName = !mine && (showDay || lastAuthor !== m.author_id); lastAuthor = m.author_id;
          const r = prof(m.author_id)?.role;
          return (
            <div key={m.id}>
              {showDay && <div className="chat-day"><span>{day}</span></div>}
              <div className={`bubble-row ${mine ? "mine" : ""}`}>
                <div className={`bubble msg ${mine ? "me" : ""} ${showName ? "first" : ""}`}>
                  {showName && <div className={`bubble-name r-${r}`}>{name(m.author_id)} <span>· {ROLE_SHORT[r] || ROLE[r] || ""}</span></div>}
                  <span className="bubble-text">{m.body}</span>
                  <span className="bubble-meta">{time(m.created_at)}{mine && <Ticks s={chat.status(m)} />}</span>
                </div>
              </div>
            </div>);
        })}
      </div>
      <form className="chat-compose" id="msgf" onSubmit={send}>
        <div className="chat-input">
          <textarea ref={input} name="body" rows={1} placeholder="Type a message" value={body} className={err ? "invalid" : ""}
            onChange={(e) => { setBody(e.target.value); setErr(""); }} onKeyDown={onKey} aria-label="Message" />
          {err && <div className="field-err" role="alert">{err}</div>}
        </div>
        <button className="btn primary chat-send" disabled={busy || !body.trim()} aria-label="Send" title="Send (Enter)"><Icon name="send" size={18} /></button>
      </form>
    </div>
  );
}
