// =====================================================================
//  SIMO — configuration
//  Supabase keys come from the file .env.local in the project folder:
//      VITE_SUPABASE_URL=https://xxxx.supabase.co
//      VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
//  Without them the app runs in DEMO MODE (data stored in this browser only).
// =====================================================================
const env = (typeof import.meta !== "undefined" && import.meta.env) || {};

const config = {
  SUPABASE_URL: env.VITE_SUPABASE_URL || "",
  // Publishable key (sb_publishable_...) — or the legacy "anon" key. Safe in the browser; RLS protects the data.
  SUPABASE_ANON_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || "",

  APP_NAME: "SIMO",
  APP_TAGLINE: "SIWES Logbook & Industrial Training Monitoring System",

  // Optional: name of an institution running this platform, shown in the top bar.
  // Leave empty for an institution-neutral site. Never printed on the Standard SIWES Report.
  INSTITUTION_NAME: "",
  PROGRAMME_NAME: "Students Industrial Work Experience Scheme (SIWES)",

  // MIVA Field Practicum Logbook template
  LOGBOOK_TITLE: "Field Practicum",
  LOGBOOK_SUBTITLE: "Log Book for SIWES I & SIWES II",
  LOGO_COVER: "/assets/logo-cover.png",
  LOGO_FOOTER: "/assets/logo-footer.png",

  // Scoring sheet by the Assessment Committee — marks per component (total 100)
  WEIGHTS: { attendance: 10, logbook: 20, industry: 30, lecturer: 20, report: 20 },
};

export default config;
