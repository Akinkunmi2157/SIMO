// Shows who has signed a page, with their signature, date and comment
import { fmt, iso } from "../lib/logic";
import Icon from "./Icon";

function Signer({ label, name, image, at, comment }) {
  return (
    <div className={`signer ${at ? "done" : ""}`}>
      <div className="signer-top"><Icon name={at ? "check" : "clock"} size={15} /><b>{label}</b></div>
      {at ? <><img src={image} alt={`Signature of ${name}`} /><small>{name} · {fmt(iso(at))}</small>{comment && <p className="pre">“{comment}”</p>}</> : <small>Waiting to sign</small>}
    </div>
  );
}

export default function Signers({ p }) {
  return (
    <div className="signers">
      <Signer label="Industry supervisor" name={p.industry_name} image={p.industry_signature} at={p.industry_signed_at} comment={p.industry_comment} />
      <Signer label="School supervisor" name={p.school_name} image={p.school_signature} at={p.school_signed_at} comment={p.school_comment} />
    </div>
  );
}

export function PageStatus({ p }) {
  if (!p || p.status === "draft") return <span className="pill private">Private</span>;
  if (p.status === "returned") return <span className="pill rejected">Needs correction</span>;
  const n = [p.industry_signed_at, p.school_signed_at].filter(Boolean).length;
  return n === 2 ? <span className="pill approved">Signed by both</span> : <span className="pill pending">{n ? "1 of 2 signed" : "Waiting for signatures"}</span>;
}
