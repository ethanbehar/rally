// mailer: the emails Rally sends on its own, worked through from the database.
//   1. an alert to the admins when many people are hitting errors (admin_alerts)
//   2. "you're invited to <club> on rally" for the emails an officer pasted that aren't on Rally yet (org_email_invites)
// The database calls this (with the same private token the moderation function uses) whenever there is something new.
// It sends through Resend. Needs RESEND_API_KEY in Supabase → Edge Functions → Secrets (MAIL_FROM is optional; the
// sender's domain has to be verified in Resend). Until the key is set it does nothing and says so; the in-app alert
// and the invites themselves still work.
import { admin, fail, json } from "../_shared/clients.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const page = (lead: string, head: string, lines: string[], foot: string) => `<!doctype html><html><body style="margin:0;background:#faf6ee;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#4E4440">
<div style="max-width:480px;margin:0 auto;padding:36px 24px">
<p style="font-size:15px;font-weight:700;color:#9A565C;margin:0 0 6px">${esc(lead)}</p>
<h1 style="font-size:26px;line-height:1.15;margin:0 0 14px">${esc(head)}</h1>
${lines.map((l) => `<p style="font-size:16px;line-height:1.5;margin:0 0 14px">${l}</p>`).join("\n")}
<p style="font-size:13px;color:#756E6A;margin:22px 0 0">${esc(foot)} Sidetask LLC · 595 New Loudon Rd, Box 114, Latham, NY 12110</p>
</div></body></html>`;

Deno.serve(async (req) => {
  const db = admin();
  const { data: tok } = await db.from("app_secrets").select("v").eq("k", "automod_token").maybeSingle();
  if (!tok?.v || req.headers.get("x-automod-token") !== tok.v) return fail("forbidden", 403);
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ sent: 0, reason: "not set up" });
  const from = Deno.env.get("MAIL_FROM") ?? Deno.env.get("WAITLIST_FROM") ?? "Rally <hello@rallyu.app>";
  const send = async (batch: { to: string; subject: string; html: string }[]) => {
    if (!batch.length) return true;
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(batch.map((m) => ({ from, to: [m.to], subject: m.subject, html: m.html }))),
    });
    return r.ok;
  };
  let sent = 0;

  // 1. error alerts, to every admin
  const { data: alerts } = await db.from("admin_alerts").select("id, title, body").is("emailed_at", null).gt("created_at", new Date(Date.now() - 6 * 3600e3).toISOString()).limit(5);
  if (alerts?.length) {
    const { data: adm } = await db.from("admins").select("user_id");
    const { data: who } = await db.from("profiles").select("school_email, personal_email").in("id", (adm ?? []).map((a) => a.user_id));
    const emails = [...new Set((who ?? []).map((p) => p.personal_email ?? p.school_email).filter(Boolean))] as string[];
    for (const a of alerts) {
      const ok = await send(emails.map((to) => ({ to, subject: `rally: ${a.title}`, html: page("heads up", a.title, [`the most common one: <b>${esc(a.body ?? "unknown")}</b>`, `open <b>rallyu.app/admin</b> → errors to see what people are hitting.`], "you get this because you're an admin on rally.") })));
      if (ok) { await db.from("admin_alerts").update({ emailed_at: new Date().toISOString() }).eq("id", a.id); sent += emails.length; }
    }
  }

  // 2. club invites
  const { data: inv } = await db.from("org_email_invites").select("org_id, email, org:orgs(name)").is("emailed_at", null).is("joined_at", null).limit(100);
  if (inv?.length) {
    const ok = await send(inv.map((i) => {
      const club = (i.org as unknown as { name: string } | null)?.name ?? "your club";
      return { to: i.email as string, subject: `${club} is on rally`, html: page("you're invited", `${club} is on rally`, [`an officer added you to ${esc(club)}'s list. rally is where the club posts its events, chats and dues.`, `go to <b>rallyu.app</b> and sign up with <b>${esc(i.email as string)}</b>. you'll land in the club automatically.`], `you got this because an officer of ${club} entered your email.`) };
    }));
    if (ok) { for (const i of inv) await db.from("org_email_invites").update({ emailed_at: new Date().toISOString() }).eq("org_id", i.org_id).eq("email", i.email); sent += inv.length; }
  }
  return json({ sent });
});
