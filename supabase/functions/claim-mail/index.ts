// claim-mail: an admin said yes to someone who runs a club. Makes their private one-time link and emails it to the school
// address they asked with, so only the person who can read that inbox gets it. Same Resend setup as notify-waitlist.
// Without it set up (or if the send fails) it hands the link back and the admin page opens an email to send by hand.
import { asCaller, cors, fail, json } from "../_shared/clients.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = asCaller(req);
  const { ask } = (await req.json().catch(() => ({}))) as { ask?: string };
  if (!ask) return fail("which request?");
  const { data, error } = await db.rpc("admin_club_ask_yes", { ask });   // refuses anyone who isn't an admin
  if (error) return fail(error.message);
  const d = data as { code: string; expires_at: string; email: string; name: string; club: string };
  const url = `https://rallyu.app/claim/${d.code}`;
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ ...d, sent: false });
  const first = d.name.split(" ")[0];
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("WAITLIST_FROM") ?? "rally <hello@rallyu.app>", to: [d.email], reply_to: "hello@rallyu.app", subject: `${d.club} on rally`,
      text: `hi ${first}, here's your link to take over ${d.club}'s page on rally: ${url}\n\nsign in with this email. the link works once and lasts 14 days. didn't ask for this? ignore it, or reply and tell us.`,
      html: `<!doctype html><html><body style="margin:0;background:#faf6ee;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#4E4440"><div style="max-width:480px;margin:0 auto;padding:36px 24px">
<h1 style="font-size:26px;line-height:1.2;margin:0 0 14px">${esc(d.club)} is ready for you</h1>
<p style="font-size:16px;line-height:1.5;margin:0 0 22px">hi ${esc(first)}, this link makes the page yours. sign in with this email and it's done.</p>
<p style="margin:0 0 22px"><a href="${url}" style="display:inline-block;background:#4E3A2E;color:#fffdf6;text-decoration:none;font-weight:700;font-size:16px;padding:13px 22px;border-radius:12px">take over the page</a></p>
<p style="font-size:14px;line-height:1.5;color:#6b5d55;margin:0 0 22px">it works once and lasts 14 days. didn't ask for this? ignore it, or reply and tell us.</p>
<p style="font-size:13px;color:#8f8986;margin:0">Sidetask LLC · 595 New Loudon Rd, Box 114, Latham, NY 12110</p></div></body></html>` }),
  }).catch(() => null);
  return json({ ...d, sent: !!r?.ok });
});
