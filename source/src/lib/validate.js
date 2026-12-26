// =====================================================================
//  Content checks for every form in SIMO.
//  Each rule returns an error message (string) or "" when the value is OK.
//  They catch empty / too-short answers, keyboard mashing ("bjbbjjbj",
//  "asdfgh"), placeholder text ("test", "nil", "xxx"), wrong formats
//  (phone, matric number, dates) and one-word answers where a description
//  is required. They cannot prove an answer is TRUE — supervisors review that.
// =====================================================================

const PLACEHOLDERS = new Set(["test", "testing", "tester", "nil", "none", "null", "undefined", "na", "n/a", "nothing", "xxx", "xx", "x", "abc", "abcd", "qwerty",
  "asdf", "lorem", "ipsum", "idk", "dunno", "blah", "foo", "bar", "sample", "demo", "dummy", "aaa", "aaaa", "hello", "hi", "ok", "okay", "yes", "no", "nill", "nan", ".", "-", "?"]);
const STOPWORDS = new Set(("a an the and or but of to in on at for with from by about as into over under after before during through between " +
  "i we my our me us he she it they them his her their was were is are be been being am have has had do did does done will would can could should " +
  "this that these those which who what when where how also then so not no all some any each other more most than very just only also").split(" "));
const KEYBOARD_RUNS = ["qwert", "werty", "ertyu", "rtyui", "tyuio", "yuiop", "asdfg", "sdfgh", "dfghj", "fghjk", "ghjkl", "zxcvb", "xcvbn", "cvbnm", "qwer", "asdf", "zxcv", "hjkl", "jkl;", "uiop", "poiu", "oiuy", "iuyt", "uytr", "ytre", "rewq", "lkjh", "kjhg", "jhgf", "hgfd", "gfds", "fdsa", "mnbv", "nbvc", "bvcx", "vcxz"];
const TITLE = /^(dr|engr|prof|mr|mrs|ms|miss|arc|barr|pharm|rev|chief|alhaji|alhaja|hon|sir|dcn|pst|mallam|malam)\.?$/i;

const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean);
const lettersOnly = (w) => w.toLowerCase().replace(/[^a-z]/g, "");

// Does a single word look like random typing?
export function isGibberishWord(raw) {
  if (/\d/.test(raw)) return false; // codes, years, model numbers
  if (/^[A-Z]{2,6}s?$/.test(raw.replace(/[^A-Za-z]/g, ""))) return false; // acronyms: HTML, CSS, NNPC, SQL
  const w = lettersOnly(raw);
  if (w.length < 4) return false;
  if (!/[aeiouy]/.test(w)) return true; // "bjbbjjbj"
  if (/([a-z])\1\1/.test(w)) return true; // "aaaa", "hmmm"
  if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(w)) return true; // long consonant runs
  if (KEYBOARD_RUNS.some((k) => w.includes(k))) return true; // "asdfgh"
  if (/^(.{1,3})\1{2,}$/.test(w)) return true; // "jbjbjb", "asdasdasd"
  const vowelRatio = (w.match(/[aeiouy]/g) || []).length / w.length;
  if (w.length >= 8 && vowelRatio < 0.1) return true;
  return false;
}

export function gibberishShare(text) {
  const ws = words(text).filter((w) => lettersOnly(w).length >= 4);
  if (!ws.length) return 0;
  return ws.filter(isGibberishWord).length / ws.length;
}
const isPlaceholder = (s) => PLACEHOLDERS.has(String(s || "").trim().toLowerCase());

// ---------- general text ----------
// opts: { label, required, minWords, minChars, sentence (needs normal sentence words), max }
export function text(value, opts = {}) {
  const { label = "This field", required = true, minWords = 1, minChars = 2, sentence = false, max } = opts;
  const v = String(value || "").trim();
  if (!v) return required ? `${label} is required.` : "";
  if (isPlaceholder(v)) return `"${v}" isn't a real answer. Please enter the actual ${label.toLowerCase()}.`;
  if (!/[a-z]/i.test(v)) return `${label} must contain words, not only numbers or symbols.`;
  const ws = words(v);
  const g = gibberishShare(v);
  if (g > 0 && (ws.length <= 3 || g >= 0.25)) return `${label} doesn't look like real words. Please type it properly.`;
  if (ws.length >= 4) {
    const lower = ws.map((w) => w.toLowerCase().replace(/[^a-z']/g, "")).filter(Boolean);
    if (new Set(lower).size / lower.length < 0.45) return "Please avoid repeating the same words — describe what actually happened.";
    if (sentence && ws.length >= 6 && !lower.some((w) => STOPWORDS.has(w))) return "Please write in full sentences, not a list of random words.";
  }
  if (ws.length < minWords) return minWords > 1 ? `Please give more detail — at least ${minWords} words (you wrote ${ws.length}).` : `${label} is too short.`;
  if (v.length < minChars) return minWords > 1 ? `Please give more detail — your answer is too short (at least ${minChars} characters).` : `${label} is too short.`;
  if (max && v.length > max) return `${label} is too long (maximum ${max} characters).`;
  return "";
}

// ---------- specific formats ----------
export function personName(value, label = "Full name") {
  const v = String(value || "").trim();
  if (!v) return `${label} is required.`;
  if (/\d/.test(v)) return `${label} cannot contain numbers.`;
  if (/[^A-Za-zÀ-ÿ.'\- ]/.test(v)) return `${label} can only contain letters, spaces, hyphens and apostrophes.`;
  const parts = words(v).filter((w) => !TITLE.test(w));
  if (parts.length < 2) return "Enter at least your first name and surname.";
  if (parts.some((p) => lettersOnly(p).length < 2)) return "Each name should have at least 2 letters — no initials only.";
  if (parts.some((p) => isGibberishWord(p.toLowerCase()))) return `${label} doesn't look like a real name.`;
  if (parts.some((p) => isPlaceholder(p))) return `${label} doesn't look like a real name.`;
  return "";
}

export function phoneNG(value, required = true) {
  const v = String(value || "").replace(/[\s\-()]/g, "");
  if (!v) return required ? "Phone number is required." : "";
  if (!/^(\+?234|0)[789][01]\d{8}$/.test(v)) return "Enter a valid Nigerian phone number, e.g. 0803 123 4567 or +234 803 123 4567.";
  if (/^(\+?234|0)\d(\d)\2{8}$/.test(v)) return "That phone number doesn't look real.";
  return "";
}

export function matric(value) {
  const v = String(value || "").trim();
  if (!v) return "Matric / registration number is required.";
  if (!/\d/.test(v)) return "A matric number must contain digits, e.g. CSC/2021/045 or 190805042.";
  if (!/^[A-Za-z0-9][A-Za-z0-9/\-. ]{3,29}$/.test(v)) return "Use only letters, numbers, / - or . (4–30 characters).";
  return "";
}

export function orgName(value, label = "Organization name", required = true) {
  const v = String(value || "").trim();
  if (!v) return required ? `${label} is required.` : "";
  if (v.length < 2 || !/[a-z]{2}/i.test(v)) return `${label} is too short.`;
  return text(v, { label, required, minChars: 2 });
}

const INSTITUTION_WORDS = /(universit|polytechnic|college|institute|school|academy|technolog|poly\b)/i;
export function institution(value, knownNames) {
  const v = String(value || "").trim();
  if (!v) return "Choose your institution from the list.";
  if (knownNames && knownNames.has(v)) return "";
  const t = text(v, { label: "Institution", minChars: 6, minWords: 2 });
  if (t) return t;
  const meaningful = words(v).map(lettersOnly).filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !INSTITUTION_WORDS.test(w));
  if (!INSTITUTION_WORDS.test(v) || !meaningful.length) return "Pick your institution from the list. If it isn't listed, type its full official name (e.g. \"… University, Town\" or \"… Polytechnic, Town\").";
  return "";
}

export function address(value, required = true) {
  const v = String(value || "").trim();
  if (!v) return required ? "Address is required." : "";
  const t = text(v, { label: "Address", minChars: 10, minWords: 3 });
  if (t) return t.replace("at least 3 words", "a street, area and town/city");
  return "";
}

export function lines(value, { label = "This list", required = false, max = 6 } = {}) {
  const ls = String(value || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (!ls.length) return required ? `${label} is required.` : "";
  for (const [i, l] of ls.entries()) {
    const e = text(l, { label: `"${l.length > 30 ? l.slice(0, 30) + "…" : l}"`, minChars: 3 });
    if (e) return ls.length > 1 ? `Line ${i + 1}: ${e}` : e;
  }
  if (ls.length > max) return `List at most ${max} items (one per line).`;
  return "";
}

export function trainingDates(start, end) {
  const e = {};
  if (!start) e.start_date = "Start date is required.";
  if (!end) e.end_date = "End date is required.";
  if (e.start_date || e.end_date) return e;
  const a = new Date(start + "T12:00:00"), z = new Date(end + "T12:00:00"), now = new Date();
  const days = (z - a) / 864e5;
  if (a < new Date(now.getFullYear() - 2, now.getMonth(), now.getDate())) e.start_date = "The start date can't be more than 2 years ago.";
  else if (a > new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())) e.start_date = "The start date can't be more than a year from now.";
  if (z <= a) e.end_date = "The end date must be after the start date.";
  else if (days < 28) e.end_date = "SIWES training lasts at least 4 weeks — check the end date.";
  else if (days > 366) e.end_date = "SIWES training can't be longer than 12 months — check the end date.";
  return e;
}

export function password(value) {
  const v = String(value || "");
  if (v.length < 8) return "Use at least 8 characters.";
  if (!/[a-z]/i.test(v) || !/\d/.test(v)) return "Use letters and at least one number.";
  if (/^(.)\1+$/.test(v) || /^(password|12345678|qwerty)/i.test(v)) return "That password is too easy to guess.";
  return "";
}

export function score(value, min = 0, max = 100) {
  if (value === "" || value === null || value === undefined) return "A score is required.";
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return `Enter a whole number from ${min} to ${max}.`;
  return "";
}

// Run several checks: rules = { field: () => message }. Returns { field: message } for failures.
export function check(rules) {
  const out = {};
  for (const [k, fn] of Object.entries(rules)) { const m = typeof fn === "function" ? fn() : fn; if (m) out[k] = m; }
  return out;
}

// Scroll to and focus the first field with an error
export function focusFirstError(errors, root = document) {
  const k = Object.keys(errors)[0];
  if (!k) return;
  requestAnimationFrame(() => {
    const el = root.querySelector(`[name="${k}"], #${k}`);
    if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus({ preventScroll: true }); }
  });
}

// Chat messages: short replies ("ok", "yes sir", "👍") are fine — only keyboard mashing is refused
export function chatMessage(value) {
  const v = String(value || "").trim();
  if (!v) return "Type a message first.";
  if (v.length > 4000) return "Messages can be at most 4000 characters.";
  const ws = words(v).filter((w) => !/\d/.test(w) && lettersOnly(w).length >= 4);
  if (ws.length && ws.filter(isGibberishWord).length / ws.length >= 0.5) return "That message doesn't look like real words.";
  return "";
}
