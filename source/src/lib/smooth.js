// Quick, smooth screen changes using the browser's View Transitions.
// Browsers without it (or people who prefer less motion) simply see the new screen at once.
import { flushSync } from "react-dom";

let latest = 0;
// kind: "enter" (sign-in to setup), "home" (to the dashboard), "next" / "back" (between steps)
export function smooth(update, kind) {
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || calm) { update(); return; }
  const root = document.documentElement, id = ++latest;
  root.dataset.move = kind;
  const t = document.startViewTransition(() => flushSync(update));
  t.ready.catch(() => {}); // skipped, e.g. the tab is in the background: the update still runs
  t.finished.catch(() => {}).then(() => { if (id === latest) delete root.dataset.move; });
}
