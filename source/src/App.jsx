// Root component: sign-in, account setup, then the role's pages inside the app shell
import { useEffect, useRef, useState } from "react";
import cfg from "./config";
import DB from "./lib/db";
import { ROLE, initials } from "./lib/logic";
import { missingSetup } from "./lib/onboarding";
import { useRoute, navigate } from "./lib/router";
import { useApp } from "./context";
import Icon from "./components/Icon";
import Auth, { SetNewPassword } from "./pages/Auth";
import Onboarding from "./pages/Onboarding";
import { StudentDashboard, Logbook, Reports, Placement } from "./pages/Student";
import Messages from "./pages/Messages";
import { useChat } from "./chat";
import { SupervisorDashboard } from "./pages/Supervisor";
import StudentDetail from "./pages/StudentDetail";
import { AdminOverview, AssignSupervisors, Users } from "./pages/Admin";
import Account from "./pages/Account";
import TrainingReport from "./pages/TrainingReport";

const NAV = {
  student: [["dashboard", "Dashboard", "home"], ["logbook", "Daily Logbook", "book"], ["reports", "Weekly & Monthly Reports", "file"],
    ["messages", "Messages", "chat"], ["placement", "Placement & Bio-data", "id"], ["report", "Training Report", "print"]],
  industry_supervisor: [["dashboard", "My Students", "users"], ["messages", "Messages", "chat"], ["account", "My Profile", "user"]],
  school_supervisor: [["dashboard", "My Students", "users"], ["messages", "Messages", "chat"], ["account", "My Profile", "user"]],
  admin: [["dashboard", "Overview", "chart"], ["messages", "Messages", "chat"], ["assign", "Assign Supervisors", "link"], ["users", "Users", "users"], ["account", "My Profile", "user"]],
};

function Page({ route }) {
  const { me } = useApp();
  const [page, a1, a2] = route;
  if (page === "messages") return <Messages sid={a1} />;
  if (me.role === "student") {
    const P = { dashboard: StudentDashboard, logbook: Logbook, reports: Reports, placement: Placement }[page];
    if (page === "report") return <TrainingReport sid={me.id} />;
    return P ? <P /> : <StudentDashboard />;
  }
  if (page === "student" && a1) return <StudentDetail key={a1} sid={a1} tab={a2 || "logbook"} />;
  if (page === "account") return <Account />;
  if (me.role === "admin") {
    if (page === "assign") return <AssignSupervisors />;
    if (page === "users") return <Users />;
    return <AdminOverview />;
  }
  return <SupervisorDashboard />;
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
          <a href={me.role === "student" ? "#/placement" : "#/account"} onClick={() => setOpen(false)}><Icon name="user" size={16} /> {me.role === "student" ? "Placement & profile" : "My profile"}</a>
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
  const { me, myStudent, refresh, studentInst, recovery, toast } = useApp();
  const chat = useChat();
  const route = useRoute();
  const [menu, setMenu] = useState(false);

  // Invitation links (#/join/CODE): remember the code, then accept it once signed in
  useEffect(() => {
    if (route[0] === "join" && route[1]) { try { localStorage.setItem("simo_invite", route[1]); } catch { /* storage unavailable */ } }
    if (!me) return;
    let code = null; try { code = localStorage.getItem("simo_invite"); } catch { /* unavailable */ }
    if (!code) return;
    try { localStorage.removeItem("simo_invite"); } catch { /* unavailable */ }
    DB.rpc("accept_invitation", { code }).then((r) => {
      toast(`You're now linked to ${r.student_name} as their supervisor`);
      refresh(); chat.reload();
      navigate(`#/student/${r.student_id}`);
    }).catch((e) => { toast(e.message || "Could not accept the invitation", true); if (route[0] === "join") navigate("#/dashboard"); });
  }, [me?.id, route[0], route[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me === undefined) return <div className="boot"><div className="logo-mark">S</div>Loading {cfg.APP_NAME}…</div>;
  if (recovery) return <SetNewPassword />;
  if (!me) return <Auth />;
  if (missingSetup(me, myStudent).length) return <Onboarding />;

  const active = route[0] === "student" ? "dashboard" : route[0];
  const logout = async () => { await DB.signOut(); navigate(""); refresh(); };
  const reset = (e) => { e.preventDefault(); if (window.confirm("Reset all demo data to the original sample?")) { DB.reset(); navigate(""); refresh(); } };
  const where = [studentInst || (me.role === "school_supervisor" ? me.institution : me.role === "industry_supervisor" ? me.organisation : "") || cfg.INSTITUTION_NAME].filter(Boolean)[0];

  return (
    <div className="shell enter">
      <aside className={`side ${menu ? "open" : ""}`} id="side">
        <div className="logo"><div className="logo-mark">S</div><div><b>{cfg.APP_NAME}</b><span>SIWES Training Monitoring</span></div></div>
        <div className="nav-label">Menu</div>
        <nav className="nav" onClick={() => setMenu(false)}>
          {NAV[me.role].map(([k, l, ic]) => (
            <a key={k} href={`#/${k}`} className={k === active ? "active" : ""}><Icon name={ic} size={18} /><span>{l}</span>
              {k === "messages" && chat.totalUnread > 0 && <span className="nav-badge" id="navUnread">{chat.totalUnread}</span>}</a>))}
        </nav>
        <div className="side-foot">
          {DB.mode === "demo" && <div className="demo-note"><span className="badge-demo">Demo mode</span><a href="#" onClick={reset}>Reset data</a></div>}
          <UserCard me={me} photo={myStudent?.photo} onSignOut={logout} />
        </div>
      </aside>
      {menu && <div className="side-scrim" onClick={() => setMenu(false)} />}
      <main className="main">
        <div className="topbar">
          <button className="btn sm menu-btn" onClick={() => setMenu(!menu)} aria-label="Menu"><Icon name="menu" size={18} /></button>
          {where && <span className="where"><Icon name={me.role === "industry_supervisor" ? "building" : "school"} size={15} /> {where}</span>}
          <div className="spacer" />
          <span className="today"><Icon name="calendar" size={15} /> {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
        </div>
        <div id="main"><Page route={route} /></div>
      </main>
    </div>
  );
}
