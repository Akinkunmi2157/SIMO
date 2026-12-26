// Messages: students see their conversation with both supervisors;
// supervisors and the coordinator see a list of conversations (one per student).
import { useState } from "react";
import { useApp } from "../context";
import { useChat } from "../chat";
import { navigate } from "../lib/router";
import ChatThread, { Avatar, NotifyPrompt, Ticks } from "../components/Chat";
import { Empty, Loading } from "../components/ui";
import Icon from "../components/Icon";

const when = (iso) => {
  const d = new Date(iso), t = new Date();
  if (d.toDateString() === t.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export default function Messages({ sid }) {
  const { me, name } = useApp();
  const chat = useChat();
  const [q, setQ] = useState("");
  if (!chat.ready) return <Loading />;

  if (me.role === "student") return (
    <div className="msg-page">
      <h1>Messages</h1>
      <NotifyPrompt />
      <div className="card chat-card"><ChatThread sid={me.id} /></div>
    </div>);

  const items = chat.threads.map((id) => {
    const ms = chat.messages(id), last = ms[ms.length - 1];
    return { id, last, unread: chat.unread(id), st: chat.student(id) };
  }).filter((x) => !q.trim() || name(x.id).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, z) => (z.last?.created_at || "").localeCompare(a.last?.created_at || "") || name(a.id).localeCompare(name(z.id)));
  const open = sid && chat.threads.includes(sid) ? sid : null;

  return (
    <div className="msg-page">
      <h1>Messages</h1>
      <NotifyPrompt />
      <div className={`card chat-card split ${open ? "has-open" : ""}`}>
        <aside className="chat-list">
          <div className="chat-search"><input placeholder="Search students" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chats" /></div>
          {chat.threads.length === 0 ? (
            <Empty icon="users" title="No students yet">Students appear here once they're linked to you — they can send you an invite link from SIMO, or the SIWES coordinator can assign them.</Empty>
          ) : items.length === 0 ? <div className="chat-none">No student matches "{q}".</div> : (
            <ul>{items.map(({ id, last, unread, st }) => (
              <li key={id}>
                <a href={`#/messages/${id}`} className={`chat-item ${open === id ? "active" : ""} ${unread ? "unread" : ""}`} data-chat={id}>
                  <Avatar id={id} photo={st?.photo} size={44} />
                  <span className="chat-item-main">
                    <span className="chat-item-top"><b>{name(id)}</b>{last && <small>{when(last.created_at)}</small>}</span>
                    <span className="chat-item-bottom">
                      <span className="chat-preview">{last ? <>{last.author_id === me.id && <><Ticks s={chat.status(last)} /> </>}{last.author_id !== me.id && last.author_id !== id ? name(last.author_id).split(" ").slice(-1)[0] + ": " : ""}{last.body}</> : <i>No messages yet</i>}</span>
                      {unread > 0 && <span className="badge-unread">{unread}</span>}
                    </span>
                  </span>
                </a>
              </li>))}
            </ul>)}
        </aside>
        <section className="chat-pane">
          {open ? <ChatThread key={open} sid={open} onBack={() => navigate("#/messages")} />
            : <div className="chat-placeholder"><Icon name="chat" size={40} /><h3>Your SIWES conversations</h3><p>Choose a student to read and reply. Each conversation includes the student and both of their supervisors.</p></div>}
        </section>
      </div>
    </div>
  );
}
