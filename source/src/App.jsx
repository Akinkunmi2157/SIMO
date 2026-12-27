// Root component: sign-in, account setup, then the student's or supervisor's pages
import { useEffect, useRef, useState } from "react";
import cfg from "./config";
import DB from "./lib/db";
import { ROLE, initials } from "./lib/logic";
import { missingSetup } from "./lib/onboarding";
import { useRoute, navigate } from "./lib/router";
import { clearInvite, isOffline, saveInvite, savedInvite } from "./lib/invite";
import { useApp } from "./context";
import Icon from "./components/Icon";
import Auth, { SetNewPassword } from "./pages/Auth";
import Onboarding from "./pages/Onboarding";
import StudentDashboard from "./pages/StudentDashboard";
import Logbook from "./pages/Logbook";
import Details from "./pages/Details";
import PrintLogbook from "./pages/PrintLogbook";
import { SupervisorDashboard, StudentPages } from "./pages/Supervisor";
import Account from "./pages/Account";

const SUPERVISOR = [["dashboard", "Dashboard", "home"], ["account", "My profile", "user"]];
const NAV = {
  student: [["dashboard", "Dashboard", "home"], ["logbook", "My logbook", "book"], ["details", "My details", "id"], ["print", "Print logbook", "print"]],
  industry_supervisor: SUPERVISOR,
  school_supervisor: SUPERVISOR,
};

function Page({ route: [page, id] }) {
  const { me } = useApp();
  if (me.role === "student") {
    const P = { logbook: Logbook, details: Details, print: PrintLogbook }[page] || StudentDashboard;
    return <P />;
  }
  if (page === "student" && id) return <StudentPages key={id} sid={id} />;
  return page === "account" ? <Account /> : <SupervisorDashboard />;
}

function UserCard({ me, photo, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div className="usercard" ref={ref}>
      {open && (
        <div className="usermenu">
          <div className="usermenu-email">{me.email}</div>
          <a href={me.role === "student" ? "#/details" : "#/account"} onClick={() => setOpen(false)}><Icon name="user" size={16} /> {me.role === "student" ? "My details" : "My profile"}</a>
          <button type="button" id="logout" onClick={onSignOut}><Icon name="logout" size={16} /> Sign out</button>
        </div>)}
      <button type="button" className="usercard-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="avatar">{photo ? <img src={photo} alt="" /> : initials(me.full_name || me.email)}</span>
        <span className="usercard-text"><b>{me.full_name || me.email}</b><small>{ROLE[me.role]}</small></span>
        <span className="usercard-more">⋯</span>
      </button>
    </div>
  );
}

export default function App() {
  const { me, failed, myStudent, refresh, recovery, toast } = useApp();
  const route = useRoute();
  const [menu, setMenu] = useState(false);

  // Invitation links (#/join/CODE): remember the link, then add the student once a supervisor is signed in
  const accepting = useRef(false);
  useEffect(() => {
    const opened = route[0] === "join";
    if (opened && route[1]) saveInvite(route[1]);
    const code = me && savedInvite();
    if (!code || accepting.current) return;
    accepting.current = true;
    DB.rpc("accept_invitation", { code }).then((r) => {
      clearInvite();
      if (!r.already) { toast(`${r.student_name} has been added to your students`); refresh(); }
    }).catch((e) => {
      if (isOffline(e)) { toast("No connection. We'll add your student when you're back online.", true); return; } // keep the link and try again next time
      clearInvite();
      if (opened) toast(e.message);
    }).finally(() => { accepting.current = false; if (opened) navigate("#/dashboard"); });
  }, [me?.id, route[0], route[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = async () => { await DB.signOut(); navigate(""); refresh(); };

  if (me === undefined) return failed
    ? <div className="boot"><div className="logo-mark">S</div><p>We couldn't connect. Check your internet and try again.</p><button className="btn primary" onClick={refresh}>Try again</button></div>
    : <div className="boot"><div className="logo-mark">S</div>Loading {cfg.APP_NAME}…</div>;
  if (recovery) return <SetNewPassword />;
  if (!me) return <Auth />;
  if (!NAV[me.role]) return <div className="boot"><p>This account isn't a student or supervisor account, so there is nothing to show here.</p><button className="btn" onClick={logout}>Sign out</button></div>;
  if (missingSetup(me, myStudent).length) return <Onboarding />;

  const active = route[0] === "student" ? "dashboard" : NAV[me.role].some(([k]) => k === route[0]) ? route[0] : "dashboard";
  return (
    <div className="shell enter">
      <aside className={`side ${menu ? "open" : ""}`} id="side">
        <div className="logo"><div className="logo-mark">S</div><div><b>{cfg.APP_NAME}</b><span>SIWES logbook</span></div></div>
        <nav className="nav" onClick={() => setMenu(false)}>
          {NAV[me.role].map(([k, l, ic]) => <a key={k} href={`#/${k}`} className={k === active ? "active" : ""} aria-current={k === active ? "page" : undefined}><Icon name={ic} size={18} /><span>{l}</span></a>)}
        </nav>
        <div className="side-foot"><UserCard me={me} photo={myStudent?.photo} onSignOut={logout} /></div>
      </aside>
      {menu && <div className="side-scrim" onClick={() => setMenu(false)} />}
      <main className="main">
        <div className="topbar mobile-only"><button className="btn sm menu-btn" onClick={() => setMenu(!menu)} aria-label="Menu"><Icon name="menu" size={18} /></button><b>{cfg.APP_NAME}</b></div>
        <div id="main"><Page route={route} /></div>
      </main>
    </div>
  );
}
