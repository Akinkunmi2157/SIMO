import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import DB from "./lib/db";
import { AppProvider } from "./context";
import App from "./App";

// Errors already shown to the user as a message don't need to appear again as console errors
window.addEventListener("unhandledrejection", (e) => { if (e.reason && e.reason.shown) e.preventDefault(); });

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {DB ? <AppProvider><App /></AppProvider>
      : <div className="boot"><h1>SIMO isn't connected yet</h1><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart. See README.md.</p></div>}
  </StrictMode>
);
