// Vercel runs this once a day so the free Supabase project sees regular activity.
// It asks the database about an invitation that doesn't exist, so it reads and changes nothing.
export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return res.status(500).json({ ok: false });
  let good = 0;
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${url}/rest/v1/rpc/invitation_preview`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "keep-alive" }),
    }).catch(() => null);
    if (r?.ok) good++;
  }
  return res.status(good ? 200 : 502).json({ ok: good > 0 });
}