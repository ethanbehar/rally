// notify-waitlist: when a school opens, email everyone on its list that Rally is open for them.
// Only admins can call it. Sends through Resend (resend.com), in batches of 100.
// Needs two secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY   from resend.com → API keys
//   WAITLIST_FROM    the sender, e.g. "Rally <hello@rallyu.app>" (the domain has to be verified in Resend)
// Until RESEND_API_KEY is set this answers "not set up" and the admin page offers to copy the emails instead.
import { asCaller, cors, fail, json } from "../_shared/clients.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const body = (school: string, email: string) => `<!doctype html><html><body style="margin:0;background:#faf6ee;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#4E4440">
<div style="max-width:480px;margin:0 auto;padding:36px 24px">
<p style="font-size:15px;font-weight:700;color:#9A565C;margin:0 0 6px">you were on the list</p>
<h1 style="font-size:28px;line-height:1.15;margin:0 0 14px">rally is open at ${esc(school)}</h1>
<p style="font-size:16px;line-height:1.5;margin:0 0 14px">thanks for waiting. events, clubs, friends on the map and campus deals, all in one place, and you're one of the first in.</p>
<p style="font-size:16px;line-height:1.5;margin:0 0 22px">go to <b>rallyu.app</b> and sign in with <b>${esc(email)}</b>. we'll send you a code.</p>
<p style="font-size:13px;color:#8f8986;margin:0">you got this because you joined the ${esc(school)} list on rally. Sidetask LLC · 595 New Loudon Rd, Box 114, Latham, NY 12110</p>
</div></body></html>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = asCaller(req);
  const { data: isAdmin } = await db.rpc("is_admin");
  if (!isAdmin) return fail("admins only", 403);
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ sent: 0, reason: "not set up" });
  const from = Deno.env.get("WAITLIST_FROM") ?? "Rally <hello@rallyu.app>";
  const { k } = (await req.json().catch(() => ({}))) as { k?: string };
  if (!k) return fail("which school?");
  const { data: rows, error } = await db.rpc("waitlist_to_notify", { k });
  if (error) return fail(error.message);
  const list = (rows ?? []) as { email: string; school_name: string }[];
  let sent = 0;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(chunk.map((x) => ({ from, to: [x.email], subject: `rally is open at ${x.school_name}`, html: body(x.school_name, x.email) }))),
    });
    if (!r.ok) return json({ sent, error: `the email service said ${r.status}: ${(await r.text()).slice(0, 200)}` }, 502);
    await db.rpc("waitlist_mark_notified", { k, emails: chunk.map((x) => x.email) });
    sent += chunk.length;
  }
  return json({ sent });
});
