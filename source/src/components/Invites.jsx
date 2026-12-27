// Students invite their supervisors with a link (WhatsApp, email or copy).
// When the supervisor opens it and signs up / signs in, they are linked automatically.
import { useEffect, useState } from "react";
import DB from "../lib/db";
import { useApp } from "../context";
import Icon from "./Icon";

export const ROLE_LABEL = { industry_supervisor: "Industry-based supervisor", school_supervisor: "School supervisor" };
const COL = { industry_supervisor: "industry_supervisor_id", school_supervisor: "school_supervisor_id" };
const newCode = () => {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
};
export const inviteLink = (code) => `${window.location.origin}${window.location.pathname}#/join/${code}`;

function RoleRow({ role, student, invites, reload }) {
  const { me, name, safe, toast, refresh } = useApp();
  const [email, setEmail] = useState("");
  const linked = student?.[COL[role]];
  const inv = invites.find((i) => i.role === role && i.status === "pending");
  const who = role === "industry_supervisor" ? "my industry-based supervisor (at my place of attachment)" : "my school supervisor for SIWES";

  const create = async () => {
    const e = email.trim();
    if (e && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e)) return toast("That email address doesn't look right", true);
    await safe(() => DB.insert("invitations", { code: newCode(), student_id: me.id, role, email: e, status: "pending" }), "Invite link created");
    reload();
  };
  const cancel = async () => { await safe(() => DB.update("invitations", inv.id, { status: "cancelled" }), "Invite cancelled"); reload(); };
  const unlink = async () => {
    if (!window.confirm(`Remove ${name(linked)}? They will lose access to your logbook. Pages they already signed stay signed.`)) return;
    await safe(() => DB.rpc("remove_supervisor", { which: role }), "Supervisor removed"); refresh();
  };
  const msg = inv && `Hello, I'm ${me.full_name}. Please be ${who} on SIMO, my online SIWES logbook. Open this link to join. If you already use SIMO, sign in and I will be added to your students:\n${inviteLink(inv.code)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(inv.code)); toast("Link copied — paste it into a message"); }
    catch { window.prompt("Copy this link:", inviteLink(inv.code)); }
  };

  return (
    <div className={`invite-row ${linked ? "linked" : ""}`} data-role={role}>
      <div className="invite-who">
        <span className="avatar"><Icon name={role === "industry_supervisor" ? "building" : "school"} size={18} /></span>
        <div><b>{ROLE_LABEL[role]}</b>
          <small>{linked ? <><Icon name="check" size={13} strokeWidth={2.6} /> {name(linked)}</> : inv ? "Invite sent — waiting for them to join" : "Not linked yet"}</small></div>
      </div>
      {linked && <button type="button" className="btn sm ghost" onClick={unlink}>Remove</button>}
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
  const [invites, setInvites] = useState([]);
  const [n, setN] = useState(0);
  useEffect(() => { DB.list("invitations", { student_id: me.id }).then(setInvites).catch(() => setInvites([])); }, [me.id, n, myStudent]);
  return (
    <div className="card invites" id="invite">
      <div className="card-h"><h3>My supervisors</h3></div>
      {["industry_supervisor", "school_supervisor"].map((r) => <RoleRow key={r} role={r} student={myStudent} invites={invites} reload={() => setN(n + 1)} />)}
      <p className="small muted" style={{ margin: ".4rem 0 0" }}>Each link works once. Send it only to that supervisor, because whoever opens it can sign your logbook. If they already use SIMO, they sign in with the same account.</p>
    </div>
  );
}
