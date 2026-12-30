// Searchable list of Nigerian universities and polytechnics. A school that is not listed can be typed.
import INSTITUTIONS from "../lib/institutions";
import Picker from "./Picker";

const ROWS = INSTITUTIONS.map(([name, type, abbr]) => ({ name, type, abbr }));
const kind = (r) => (r.type.includes("Polytechnic") ? "poly" : r.type.includes("Open") ? "odl" : "uni");
const FILTERS = [["All", () => true], ["Universities", (r) => kind(r) === "uni"], ["Polytechnics", (r) => kind(r) === "poly"], ["Open & online", (r) => kind(r) === "odl"]];

export default function InstitutionPicker(props) {
  return <Picker rows={ROWS} filters={FILTERS} name="institution" label="Institution" {...props} />;
}
