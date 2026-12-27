// =====================================================================
//  SIMO — configuration
//  Supabase keys come from the file .env.local in the project folder:
//      VITE_SUPABASE_URL=https://xxxx.supabase.co
//      VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
// =====================================================================
const env = (typeof import.meta !== "undefined" && import.meta.env) || {};

const config = {
  SUPABASE_URL: env.VITE_SUPABASE_URL || "",
  // Publishable key (sb_publishable_...) — or the legacy "anon" key. Safe in the browser; RLS protects the data.
  SUPABASE_ANON_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || "",

  APP_NAME: "SIMO",
  APP_TAGLINE: "Your SIWES logbook, online",

  PROGRAMME_NAME: "Students Industrial Work Experience Scheme (SIWES)",

  // MIVA Field Practicum Logbook template
  LOGBOOK_TITLE: "Field Practicum",
  LOGBOOK_SUBTITLE: "Log Book for SIWES I & SIWES II",
  LOGO_COVER: "/assets/logo-cover.png",
  LOGO_FOOTER: "/assets/logo-footer.png",

};

export default config;
