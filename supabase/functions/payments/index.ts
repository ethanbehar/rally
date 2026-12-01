// payments: everything money-related the app asks for.
//   { action: "hold", task_id }        poster authorizes the task's pay (card is held, not charged)
//   { action: "onboard" }              claimer sets up where payouts go (Stripe Express onboarding link)
//   { action: "capture", task_id }     called by the database webhook when a task completes
//   { action: "release", task_id }     cancel the hold (task cancelled before anyone finished it)
import { admin, APP_URL, callerId, cors, fail, json, stripe, safe } from "../_shared/clients.ts";

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let body = await req.json().catch(() => ({}));
  const db = admin();

  // Database Webhook on tasks UPDATE: { type, table, record, old_record }
  if (body.record && body.table === "tasks") {
    const r = body.record, old = body.old_record ?? {};
    if (r.status === old.status) return json({ skipped: true });
    if (r.status === "completed") body = { action: "capture", task_id: r.id };
    else if (r.status === "cancelled") body = { action: "release", task_id: r.id };
    else return json({ skipped: true });
  }

  // capture/release come from the database webhook, authenticated with a shared secret
  if (body.action === "capture" || body.action === "release") {
    if (req.headers.get("x-rally-secret") !== Deno.env.get("RALLY_WEBHOOK_SECRET")) return fail("forbidden", 403);
    const { data: task } = await db.from("tasks").select("id, payment_intent_id, status").eq("id", body.task_id).single();
    if (!task?.payment_intent_id) return json({ skipped: true });
    if (body.action === "capture" && task.status === "completed") {
      await stripe.paymentIntents.capture(task.payment_intent_id);
    } else if (body.action === "release" && task.status === "cancelled") {
      await stripe.paymentIntents.cancel(task.payment_intent_id);
    }
    return json({ ok: true });
  }

  const uid = await callerId(req);
  if (!uid) return fail("sign in first", 401);
  const { data: me } = await db.from("profiles").select("id, full_name, school_email").eq("id", uid).single();
  if (!me) return fail("no profile", 404);

  // make sure the user has a Stripe customer (to pay) and a Connect account (to get paid)
  async function ensureStripe() {
    const { data: row } = await db.from("stripe_accounts").select("*").eq("user_id", uid).maybeSingle();
    if (row) return row;
    const customer = await stripe.customers.create({ email: me!.school_email, name: me!.full_name, metadata: { rally_user: uid! } });
    const account = await stripe.accounts.create({
      type: "express",
      country: "US",
      email: me!.school_email,
      capabilities: { transfers: { requested: true } },
      business_type: "individual",
      metadata: { rally_user: uid! },
    });
    const { data: created } = await db.from("stripe_accounts")
      .insert({ user_id: uid, account_id: account.id, customer_id: customer.id }).select().single();
    return created!;
  }

  if (body.action === "hold") {
    const { data: task } = await db.from("tasks").select("*").eq("id", body.task_id).single();
    if (!task || task.poster_id !== uid) return fail("not your task", 403);
    if (task.payment_intent_id) {
      const pi = await stripe.paymentIntents.retrieve(task.payment_intent_id);
      return json({ client_secret: pi.client_secret });
    }
    const acct = await ensureStripe();
    const ephemeral = await stripe.ephemeralKeys.create({ customer: acct.customer_id }, { apiVersion: "2024-12-18.acacia" });
    const pi = await stripe.paymentIntents.create({
      amount: task.pay_cents,
      currency: "usd",
      customer: acct.customer_id,
      capture_method: "manual",                  // hold now, charge when the task is confirmed
      description: `Rally task: ${task.title}`,
      metadata: { rally_task: task.id },
      automatic_payment_methods: { enabled: true },
    });
    await db.from("tasks").update({ payment_intent_id: pi.id }).eq("id", task.id);
    return json({ client_secret: pi.client_secret, customer: acct.customer_id, ephemeral_key: ephemeral.secret });
  }

  if (body.action === "onboard") {
    const acct = await ensureStripe();
    const link = await stripe.accountLinks.create({
      account: acct.account_id,
      refresh_url: `${APP_URL}/stripe/refresh`,
      return_url: `${APP_URL}/stripe/done`,
      type: "account_onboarding",
    });
    return json({ url: link.url });
  }

  return fail("unknown action");
}));
