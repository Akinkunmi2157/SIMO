// My Profile (supervisors): details and signature
import { useState } from "react";
import DB from "../lib/db";
import { useApp } from "../context";
import { ROLE } from "../lib/logic";
import { FieldError, PageHeader, SignaturePad, errProps } from "../components/ui";
import * as R from "../lib/rules";
import { focusFirstError } from "../lib/validate";
import InstitutionPicker from "../components/InstitutionPicker";
import Picker from "../components/Picker";
import { DEPARTMENTS, JOBS, RANKS } from "../lib/choices";

export default function Account() {
  const { me, refresh, safe } = useApp();
  const [v, setV] = useState({ full_name: me.full_name || "", phone: me.phone || "", job_title: me.job_title || "", organisation: me.organisation || "", institution: me.institution || "" });
  const [errs, setErrs] = useState({});
  const put = (k) => (x) => { setV({ ...v, [k]: x }); if (errs[k]) setErrs({ ...errs, [k]: "" }); };
  const set = (k) => (e) => put(k)(e.target.value);
  const isInd = me.role === "industry_supervisor", isSch = me.role === "school_supervisor";
  const save = async (e) => {
    e.preventDefault();
    const found = { ...R.personal(v, me.role), ...R.supervisorOrg(v, me.role) };
    setErrs(found);
    if (Object.keys(found).length) return focusFirstError(found);
    const t = (x) => String(x || "").trim();
    const patch = { full_name: t(v.full_name), phone: t(v.phone), job_title: t(v.job_title), organisation: t(v.organisation), ...(isSch ? { institution: t(v.institution) } : {}) };
    await safe(() => DB.update("profiles", me.id, patch), "Profile saved");
    refresh();
  };
  const saveSig = async (url) => { await safe(() => DB.saveSignature(me.id, url), "Signature saved"); refresh(); };
  return (
    <>
      <PageHeader eyebrow={ROLE[me.role]} title="My Profile" subtitle="Your name, position and signature appear on the logbook pages you sign." />
      <div className="grid g2">
        <form className="card allow-pop" id="af" onSubmit={save} noValidate>
          <div className="card-h"><h3>Details</h3></div>
          <div className="form-grid">
            <div><label>Full name</label><input name="full_name" required value={v.full_name} onChange={set("full_name")} {...errProps(errs, "full_name")} /><FieldError msg={errs.full_name} /></div>
            <div><label>Phone</label><input name="phone" type="tel" value={v.phone} onChange={set("phone")} {...errProps(errs, "phone")} /><FieldError msg={errs.phone} /></div>
            <div><label>{isInd ? "Position / job title" : "Rank / title"}</label><div className={errs.job_title ? "invalid" : ""}><Picker rows={isInd ? JOBS : RANKS} name="job_title" label={isInd ? "Position / job title" : "Rank / title"} value={v.job_title} onChange={put("job_title")} /></div><FieldError msg={errs.job_title} /></div>
            <div><label>{isInd ? "Company / organization" : "Faculty / department"}</label>{isInd ? <input name="organisation" value={v.organisation} onChange={set("organisation")} {...errProps(errs, "organisation")} />
              : <div className={errs.organisation ? "invalid" : ""}><Picker rows={DEPARTMENTS} name="organisation" label="Faculty / department" value={v.organisation} onChange={put("organisation")} /></div>}<FieldError msg={errs.organisation} /></div>
          </div>
          {isSch && <><label>Institution</label><div className={errs.institution ? "invalid" : ""}><InstitutionPicker value={v.institution} onChange={put("institution")} /></div><FieldError msg={errs.institution} /></>}
          <label>Email</label><input value={me.email} disabled />
          <div style={{ marginTop: "1rem" }}><button className="btn primary">Save changes</button></div>
        </form>
        <div className="card"><div className="card-h"><h3>Signature</h3></div><SignaturePad current={me.signature} onSave={saveSig} /></div>
      </div>
    </>
  );
}
