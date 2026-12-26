import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { AppProvider } from "./context";
import { ChatProvider } from "./chat";
import App from "./App";

// Errors already shown to the user as a message don't need to appear again as console errors
window.addEventListener("unhandledrejection", (e) => { if (e.reason && e.reason.shown) e.preventDefault(); });

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppProvider>
      <ChatProvider>
        <App />
      </ChatProvider>
    </AppProvider>
  </StrictMode>
);
