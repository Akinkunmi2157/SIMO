// Tiny hash router: "#/student/u-1/logbook" -> ["student", "u-1", "logbook"]
import { useEffect, useState } from "react";

const parse = () => (window.location.hash.replace(/^#\/?/, "") || "dashboard").split("/");

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const navigate = (path) => { window.location.hash = path; };
