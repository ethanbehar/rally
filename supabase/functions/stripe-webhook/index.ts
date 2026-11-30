// stripe-webhook: Stripe tells Rally when money or verification status changes.
// Point a Stripe webhook at <project>/functions/v1/stripe-webhook with these events:
//   payment_intent.amount_capturable_updated, payment_intent.canceled,
//   account.updated, identity.verification_session.verified,
//   identity.verification_session.requires_input
import { admin, stripe } from "../_shared/clients.ts";

Deno.serve(async (req) => {
  const sig = req.headers.get("stripe-signature") ?? "";
  const raw = await req.text();
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, sig, Deno.env.get("STRIPE_WEBHOOK_SECRET")!);
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  const db = admin();
  const obj = event.data.object as Record<string, any>;

  switch (event.type) {
    case "payment_intent.amount_capturable_updated": {
      // the poster's card is authorized: the task's pay is held
      const taskId = obj.metadata?.rally_task;
      if (taskId) await db.from("tasks").update({ paid_held: true }).eq("id", taskId);
      break;
    }
    case "payment_intent.canceled": {
      const taskId = obj.metadata?.rally_task;
      if (taskId) await db.from("tasks").update({ paid_held: false }).eq("id", taskId);
      break;
    }
    case "account.updated": {
      await db.from("stripe_accounts")
        .update({ payouts_enabled: !!obj.payouts_enabled, updated_at: new Date().toISOString() })
        .eq("account_id", obj.id);
      break;
    }
    case "identity.verification_session.verified": {
      const vid = obj.metadata?.rally_verification;
      if (vid) {
        const full = await stripe.identity.verificationSessions.retrieve(obj.id, { expand: ["verified_outputs"] });
        const o = (full as any).verified_outputs ?? {};
        await db.from("verifications").update({ name_on_id: [o.first_name, o.last_name].filter(Boolean).join(" ") }).eq("id", vid);
        await db.rpc("approve_verification", { v: vid });
        // Stripe keeps the images under its own retention rules; Rally never stores them.
        await stripe.identity.verificationSessions.redact(obj.id).catch(() => {});
      }
      break;
    }
    case "identity.verification_session.requires_input": {
      const vid = obj.metadata?.rally_verification;
      if (vid) {
        await db.from("verifications").update({
          status: "rejected", reviewed_at: new Date().toISOString(), reason: obj.last_error?.code ?? "could not verify",
        }).eq("id", vid);
      }
      break;
    }
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
