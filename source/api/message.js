// Emails a supervisor's message to their own students, one separate email each.
// The database decides who may write to whom (start_message in migration 007). The Brevo key never reaches the browser.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\{/g, "&#123;"); // "{" so Brevo doesn't read it as a template
const line = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Not allowed" });
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, BREVO_API_KEY: brevo, MAIL_FROM: from } = process.env;
  if (!url || !key || !brevo || !from) return res.status(503).json({ error: "Email messages aren't set up yet." });
  const auth = req.headers.authorization || "";
  if (!/^Bearer \S+$/.test(auth)) return res.status(401).json({ error: "Sign in first." });
  const { message, to } = req.body || {};
  if (typeof message !== "string" || !(to === "all" || (Array.isArray(to) && to.length))) return res.status(400).json({ error: "Choose who to send it to and write a message." });

  const r = await fetch(`${url}/rest/v1/rpc/start_message`, {
    method: "POST",
    headers: { apikey: key, Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ body: message, student_ids: to === "all" ? null : to }),
  }).catch(() => null);
  const data = await r?.json().catch(() => null);
  if (!r?.ok) return res.status(400).json({ error: data?.code === "P0001" ? data.message : "The message couldn't be sent. Please try again." });

  const sender = line(data.sender.name);
  const html = (first) => `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#17231d;line-height:1.55">
<h2 style="color:#106b40;margin:0 0 16px">SIMO</h2><p>Hello ${esc(first)},</p><p>${esc(data.body).replace(/\r?\n/g, "<br>")}</p>
<p>${esc(sender)}</p><p style="color:#55635b;font-size:13px;border-top:1px solid #dfe5e1;padding-top:12px">Your SIWES supervisor sent this through SIMO. Reply to this email to answer them.</p></div>`;
  const failed = [], queue = [...data.students];
  const worker = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const ok = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevo, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender: { name: `${sender} via SIMO`, email: from }, replyTo: { name: sender, email: data.sender.email },
          to: [{ email: s.email, name: line(s.name) }], subject: `Message from ${sender}`, htmlContent: html(line(s.name).split(" ")[0]),
        }),
      }).then(async (x) => { if (!x.ok) console.error("Brevo", x.status, await x.text()); return x.ok; }).catch((e) => { console.error("Brevo", e.message); return false; });
      if (!ok) failed.push(line(s.name));
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  const sent = data.students.length - failed.length;
  return res.status(sent ? 200 : 502).json(sent ? { sent, failed } : { error: "The email service refused the message. Please try again later." });
}
