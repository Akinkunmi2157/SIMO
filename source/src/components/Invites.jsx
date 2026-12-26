// Students invite their supervisors with a link (WhatsApp, email or copy).
// When the supervisor opens it and signs up / signs in, they are linked automatically.
import { useEffect, useState } from "react";
import DB from "../lib/db";
import { useApp } from "../context";
import { useChat } from "../chat";
import Icon from "./Icon";

export const ROLE_LABEL = { industry_supervisor: "Industry-based supervisor", school_supervisor: "Institution-based supervisor" };
const COL = { industry_supervisor: "industry_supervisor_id", school_supervisor: "school_supervisor_id" };
const newCode = () => {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
};
export const inviteLink = (code) => `${window.location.origin}${window.location.pathname}#/join/${code}`;
const local = () => /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(window.location.hostname);

function RoleRow({ role, student, invites, reload }) {
  const { me, name, safe, toast } = useApp();
  const [email, setEmail] = useState("");
  const linked = student?.[COL[role]];
  const inv = invites.find((i) => i.role === role && i.status === "pending");
  const who = role === "industry_supervisor" ? "my industry-based supervisor (at my place of attachment)" : "my institution-based supervisor (SIWES supervising lecturer)";

  const create = async () => {
    const e = email.trim();
    if (e && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e)) return toast("That email address doesn't look right", true);
    await safe(() => DB.insert("invitations", { code: newCode(), student_id: me.id, role, email: e, status: "pending" }), "Invite link created");
    reload();
  };
  const cancel = async () => { await safe(() => DB.update("invitations", inv.id, { status: "cancelled" }), "Invite cancelled"); reload(); };
  const msg = inv && `Hello, I'm ${me.full_name}. Please be ${who} on SIMO, our SIWES logbook. Open this link to sign up and you'll be linked to me automatically:\n${inviteLink(inv.code)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(inv.code)); toast("Link copied — paste it into a message"); }
    catch { window.prompt("Copy this link:", inviteLink(inv.code)); }
  };

  return (
    <div className={`invite-row ${linked ? "linked" : ""}`} data-role={role}>
      <div className="invite-who">
        <span className="avatar"><Icon name={role === "industry_supervisor" ? "building" : "school"} size={18} /></span>
        <div><b>{ROLE_LABEL[role]}</b>
          <small>{linked ? <><Icon name="check" size={13} strokeWidth={2.6} /> Linked: {name(linked)}</> : inv ? "Invite sent — waiting for them to join" : "Not linked yet"}</small></div>
      </div>
      {!linked && (inv ? (
        <div className="invite-share">
          <div className="invite-link"><code>{inviteLink(inv.code)}</code></div>
          <div className="row">
            <a className="btn sm wa" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"><Icon name="chat" size={15} /> WhatsApp</a>
            <a className="btn sm" href={`mailto:${inv.email}?subject=${encodeURIComponent("SIWES supervision on SIMO")}&body=${encodeURIComponent(msg)}`}><Icon name="inbox" size={15} /> Email</a>
            <button type="button" className="btn sm" onClick={copy} data-copy><Icon name="link" size={15} /> Copy link</button>
            <button type="button" className="btn sm ghost" onClick={cancel}>Cancel invite</button>
          </div>
        </div>
      ) : (
        <div className="invite-new row">
          <input type="email" placeholder="Their email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} aria-label={`${ROLE_LABEL[role]} email`} />
          <button type="button" className="btn sm primary" onClick={create} data-invite={role}><Icon name="plus" size={15} /> Create invite link</button>
        </div>
      ))}
    </div>
  );
}

export default function InviteSupervisors() {
  const { me, myStudent } = useApp();
  const chat = useChat();
  const [invites, setInvites] = useState([]);
  const [n, setN] = useState(0);
  useEffect(() => { DB.list("invitations", { student_id: me.id }).then(setInvites).catch(() => setInvites([])); }, [me.id, n]);
  // pick up the link as soon as a supervisor accepts (live)
  const student = chat?.student(me.id) || myStudent;
  useEffect(() => { setN((x) => x + 1); }, [student?.industry_supervisor_id, student?.school_supervisor_id]);
  return (
    <div className="card invites" id="invite">
      <div className="card-h"><h3>My supervisors</h3><span className="muted small">Invite them to SIMO — they'll be linked to you as soon as they join</span></div>
      {["industry_supervisor", "school_supervisor"].map((r) => <RoleRow key={r} role={r} student={student} invites={invites} reload={() => setN(n + 1)} />)}
      {local() && <p className="small muted invite-note"><Icon name="clock" size={13} /> You're running SIMO on this computer (localhost), so these links only open here. Once SIMO is deployed online (e.g. on Vercel), the links work on any phone or computer.</p>}
      <p className="small muted" style={{ margin: ".4rem 0 0" }}>Your SIWES coordinator can also assign or change your supervisors.</p>
    </div>
  );
}
