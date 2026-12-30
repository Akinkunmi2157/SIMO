// My details: particulars, placement and signature
import { useState } from "react";
import DB from "../lib/db";
import { useApp } from "../context";
import { readImage } from "../lib/logic";
import { FieldError, PageHeader, SignaturePad, errProps } from "../components/ui";
import InstitutionPicker from "../components/InstitutionPicker";
import Picker from "../components/Picker";
import { BUSINESSES, COURSES, FACULTIES } from "../lib/choices";
import * as R from "../lib/rules";
import { focusFirstError } from "../lib/validate";

const PLACEMENT_FIELDS = ["matric_no", "institution", "faculty", "department", "course", "level", "company_name", "company_address", "company_sector",
  "company_size", "products", "org_structure", "start_date", "end_date", "siwes_phase", "photo", "org_chart"];

export default function Details() {
  const { me, myStudent: s, refresh, safe, toast } = useApp();
  const [v, setV] = useState(null);
  const [errs, setErrs] = useState({});
  const form = v || { full_name: me.full_name || "", phone: me.phone || "", ...Object.fromEntries(PLACEMENT_FIELDS.map((k) => [k, s[k] ?? ""])), siwes_phase: s.siwes_phase || "SIWES I" };
  const put = (k) => (x) => { setV({ ...form, [k]: x }); if (errs[k]) setErrs({ ...errs, [k]: "" }); };
  const set = (k) => (e) => put(k)(e.target.value);
  const F = (k, label, type = "text", extra = {}) => <div><label>{label}</label><input name={k} type={type} value={form[k] || ""} onChange={set(k)} {...extra} {...errProps(errs, k)} /><FieldError msg={errs[k]} /></div>;
  const P = (k, label, rows) => <div><label>{label}</label><div className={errs[k] ? "invalid" : ""}><Picker rows={rows} name={k} label={label} value={form[k]} onChange={put(k)} /></div><FieldError msg={errs[k]} /></div>;
  const TA = (k, extra = {}) => <><textarea name={k} value={form[k] || ""} onChange={set(k)} {...extra} {...errProps(errs, k)} /><FieldError msg={errs[k]} /></>;

  const pickImage = async (k, e, w) => { if (!e.target.files[0]) return; const url = await safe(() => readImage(e.target.files[0], w)); setV({ ...form, [k]: url }); toast(`${k === "photo" ? "Photo" : "Chart"} ready — click Save details`); };
  const submit = async (e) => {
    e.preventDefault();
    const found = { ...R.personal(form, "student"), ...R.academic(form), ...R.placement(form), ...R.organization(form) };
    setErrs(found);
    if (Object.keys(found).length) { toast(`Please correct the ${Object.keys(found).length === 1 ? "highlighted field" : Object.keys(found).length + " highlighted fields"}`, true); return focusFirstError(found); }
    await safe(async () => {
      await DB.update("profiles", me.id, { full_name: form.full_name.trim(), phone: form.phone.trim() });
      await DB.update("students", me.id, Object.fromEntries(PLACEMENT_FIELDS.map((k) => [k, form[k] === "" && /date/.test(k) ? null : typeof form[k] === "string" ? form[k].trim() : form[k]])));
    }, "Details saved");
    setV(null); refresh();
  };
  const saveSig = async (url) => { await safe(() => DB.saveSignature(me.id, url), "Signature saved"); refresh(); };

  return (
    <>
      <PageHeader title="My details" subtitle="These fill the first pages of your logbook." />
      <form id="pf" onSubmit={submit} noValidate>
        <div className="card allow-pop">
          <h3>Student's particulars</h3>
          <div className="row" style={{ alignItems: "flex-start", gap: "1.25rem" }}>
            <div className="photo-box">{form.photo ? <img src={form.photo} alt="passport" /> : <>Passport<br />Photograph</>}</div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <label className="btn sm" style={{ margin: 0, fontWeight: 400 }}>Upload passport photograph<input type="file" accept="image/*" id="photoIn" hidden onChange={(e) => pickImage("photo", e, 360)} /></label>
              <label>SIWES phase</label>
              <select name="siwes_phase" value={form.siwes_phase} onChange={set("siwes_phase")}><option>SIWES I</option><option>SIWES II</option></select>
            </div>
          </div>
          <div className="form-grid">
            {F("full_name", "Name", "text", { required: true })}{F("matric_no", "Matric No", "text", { required: true })}
            {P("department", "Department", COURSES)}{P("course", "Course", COURSES)}
            <div><label>Level</label><select name="level" value={form.level || ""} onChange={set("level")}>
              <option value="">— select —</option>{["100", "200", "300", "400", "500", "ND I", "ND II", "HND I", "HND II"].map((l) => <option key={l}>{l}</option>)}
              {form.level && !["100", "200", "300", "400", "500", "ND I", "ND II", "HND I", "HND II"].includes(form.level) && <option>{form.level}</option>}</select></div>
            {F("phone", "Phone No", "tel", { required: true })}
            {P("faculty", "Faculty", FACULTIES)}
          </div>
          <label htmlFor="institution">Institution (university / polytechnic)</label>
          <div className={errs.institution ? "invalid" : ""}><InstitutionPicker value={form.institution} required onChange={put("institution")} /></div>
          <FieldError msg={errs.institution} />
        </div>
        <div className="card allow-pop">
          <h3>Organization / establishment in training</h3>
          <div className="form-grid">
            {F("company_name", "Name of Organization/Establishment", "text", { required: true })}{P("company_sector", "Type of Business", BUSINESSES)}
            <div><label>Size of Organization</label>
              <select name="company_size" value={form.company_size || ""} onChange={set("company_size")}>
                <option value="">— select —</option><option>Large</option><option>Medium</option><option>Small</option></select></div>
            {F("start_date", "Training start date", "date", { required: true })}{F("end_date", "Training end date", "date", { required: true })}
          </div>
          <label>Full Address of Organization/Establishment (detailed description)</label>
          {TA("company_address", { style: { minHeight: 60 } })}
          <label>Products / Jobs undertaken (one per line, up to 6)</label>
          {TA("products")}
          <label>Description of Organization Structure</label>
          {TA("org_structure", { style: { minHeight: 110 } })}
          <label>Organization chart (image)</label>
          <div className="row">
            <label className="btn sm" style={{ margin: 0, fontWeight: 400 }}>Upload chart<input type="file" accept="image/*" id="chartIn" hidden onChange={(e) => pickImage("org_chart", e, 1400)} /></label>
            {form.org_chart && <button type="button" className="btn sm" onClick={() => setV({ ...form, org_chart: "" })}>Remove chart</button>}
          </div>
          {form.org_chart && <div style={{ marginTop: ".5rem" }}><img src={form.org_chart} alt="Organization chart" style={{ maxWidth: "100%", maxHeight: 260, border: "1px solid var(--line)" }} /></div>}
        </div>
        <div className="card"><div className="row"><button className="btn primary">Save details</button></div></div>
      </form>
      <div className="card"><h3>My signature</h3><SignaturePad current={me.signature} onSave={saveSig} /></div>
    </>
  );
}
