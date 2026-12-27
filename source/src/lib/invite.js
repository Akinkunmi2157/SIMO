// The invitation link a supervisor opened (#/join/CODE), kept in this browser until they are signed in.
const KEY = "simo_invite", SEEN = "simo_seen";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* storage unavailable */ } };

export const linkCode = () => (window.location.hash.match(/^#\/join\/([\w-]+)/) || [])[1] || null;
export const savedInvite = () => linkCode() || read(KEY); // a link opened now always beats an older one
export const saveInvite = (code) => write(KEY, code);
export const clearInvite = () => write(KEY, null);
// Has anyone signed in on this device before? Then "Sign in" is a better first guess than "Create account"
export const seenBefore = () => Boolean(read(SEEN));
export const markSeen = () => write(SEEN, "1");
export const isOffline = (e) => /fetch|network|load failed|connection/i.test(e?.message || "");
