// push: sends a phone notification whenever a row lands in public.notifications.
// Hook it up as a Database Webhook: table notifications, event INSERT, POST to
// <project>/functions/v1/push with header x-rally-secret: <RALLY_WEBHOOK_SECRET>.
import { admin, fail, json } from "../_shared/clients.ts";

Deno.serve(async (req) => {
  if (req.headers.get("x-rally-secret") !== Deno.env.get("RALLY_WEBHOOK_SECRET")) return fail("forbidden", 403);
  const payload = await req.json();
  const n = payload.record;
  if (!n?.user_id) return json({ skipped: true });

  const { data: tokens } = await admin().from("push_tokens").select("token").eq("user_id", n.user_id);
  if (!tokens?.length) return json({ sent: 0 });

  const messages = tokens.map((t) => ({
    to: t.token,
    title: n.title,
    body: n.body ?? undefined,
    data: { link: n.link },
    sound: "default",
  }));
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(messages),
  });
  return json({ sent: messages.length, status: res.status });
});
