// payments: everything money-related the app asks for.
//   { action: "hold", task_id }        poster authorizes the task's pay (card is held, not charged)
//   { action: "onboard" }              claimer sets up where payouts go (Stripe Express onboarding link)
//   { action: "capture", task_id }     called by the database webhook when a task completes
//   { action: "release", task_id }     cancel the hold (task cancelled before anyone finished it)
import { admin, APP_URL, callerId, cors, fail, json, stripe, safe } from "../_shared/clients.ts";

// the poster's service fee: 10% + $1 on top of what the task pays. the same sum as task_fee_cents() in the database
const taskFee = (pay: number) => (pay > 0 ? Math.round(pay * 0.1) + 100 : 0);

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

  // Stripe's v2 API (connected accounts are created there now); the SDK in use only speaks v1
  async function v2(path: string, payload: unknown) {
    const r = await fetch(`https://api.stripe.com${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY")}`, "Stripe-Version": "2026-11-18.endive", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await r.json();
    if (!r.ok) throw new Error(out?.error?.message ?? `stripe said ${r.status}`);
    return out;
  }

  // paying for a task needs a customer; nothing else
  async function ensureCustomer() {
    const { data: row } = await db.from("stripe_accounts").select("*").eq("user_id", uid).maybeSingle();
    if (row?.customer_id) return row;
    const customer = await stripe.customers.create({ email: me!.school_email, name: me!.full_name, metadata: { rally_user: uid! } });
    const { data: saved } = await db.from("stripe_accounts")
      .upsert({ user_id: uid, customer_id: customer.id }, { onConflict: "user_id" }).select().single();
    return saved!;
  }

  // getting paid needs a connected account that can receive transfers; made the first time they set up payouts
  async function ensureAccount() {
    const row = await ensureCustomer();
    if (row.account_id) return row;
    const account = await v2("/v2/core/accounts", {
      contact_email: me!.school_email,
      display_name: me!.full_name,
      identity: { country: "us", entity_type: "individual" },
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      dashboard: "express",
      metadata: { rally_user: uid! },
    });
    const { data: saved } = await db.from("stripe_accounts").update({ account_id: account.id }).eq("user_id", uid).select().single();
    return saved!;
  }

  // lets the web card form offer "save this card" and show cards already saved to this Rally account
  async function cardSession(customer: string): Promise<string | null> {
    try {
      const cs = await stripe.customerSessions.create({
        customer,
        components: { payment_element: { enabled: true, features: {
          // every card used here is kept for next time by the payment itself (setup_future_usage below), so there is
          // no "save this card" box to tick. Stripe rejects the form if both ways of saving are switched on at once.
          payment_method_save: "disabled",
          payment_method_redisplay: "enabled", payment_method_remove: "enabled",
          payment_method_allow_redisplay_filters: ["always", "limited", "unspecified"],
        } } },
      } as never);
      return cs.client_secret;
    } catch (_) { return null; }   // the card form still works without it
  }

  // the card rally would use without asking again: the newest one saved to this account
  async function savedCard(customer: string) {
    const list = await stripe.paymentMethods.list({ customer, type: "card", limit: 10 });
    const pm = [...list.data].sort((a, b) => b.created - a.created)[0];
    if (!pm?.card) return null;
    return { id: pm.id, brand: pm.card.brand, last4: pm.card.last4, wallet: pm.card.wallet?.type ?? null };
  }

  // { action: "method" }  the saved card, if there is one
  if (body.action === "method") {
    const { data: acct } = await db.from("stripe_accounts").select("customer_id").eq("user_id", uid).maybeSingle();
    if (!acct?.customer_id) return json({ method: null });
    try { return json({ method: await savedCard(acct.customer_id) }); } catch (_) { return json({ method: null }); }
  }
  // { action: "forget", method }  take a saved card off the account
  if (body.action === "forget") {
    const { data: acct } = await db.from("stripe_accounts").select("customer_id").eq("user_id", uid).maybeSingle();
    const pm = await stripe.paymentMethods.retrieve(String(body.method));
    if (!acct?.customer_id || pm.customer !== acct.customer_id) return fail("that card isn't on your account", 403);
    await stripe.paymentMethods.detach(pm.id);
    return json({ ok: true });
  }

  if (body.action === "hold") {
    const { data: task } = await db.from("tasks").select("*").eq("id", body.task_id).single();
    if (!task || task.poster_id !== uid) return fail("not your task", 403);
    if (task.payment_intent_id) {
      const pi = await stripe.paymentIntents.retrieve(task.payment_intent_id);
      return json({ client_secret: pi.client_secret, customer_session: typeof pi.customer === "string" ? await cardSession(pi.customer) : null });
    }
    const acct = await ensureCustomer();
    // one tap: hold it on the card they already saved, with no card form at all. anything short of a clean hold
    // (the bank wants a check, the card is declined, it isn't theirs) falls through to the usual form below.
    if (body.method) {
      try {
        const pm = await stripe.paymentMethods.retrieve(String(body.method));
        if (pm.customer === acct.customer_id) {
          const quick = await stripe.paymentIntents.create({
            amount: task.pay_cents + taskFee(task.pay_cents), currency: "usd", customer: acct.customer_id, capture_method: "manual",
            description: `Rally task: ${task.title}`, metadata: { rally_task: task.id },
            payment_method: pm.id, confirm: true,
            automatic_payment_methods: { enabled: true, allow_redirects: "never" },
          });
          if (quick.status === "requires_capture") {
            await db.from("tasks").update({ payment_intent_id: quick.id, paid_held: true }).eq("id", task.id);
            return json({ held: true });
          }
          await stripe.paymentIntents.cancel(quick.id).catch(() => {});
        }
      } catch (_) { /* the form will ask for a card instead */ }
    }
    const ephemeral = await stripe.ephemeralKeys.create({ customer: acct.customer_id }, { apiVersion: "2024-12-18.acacia" });
    const pi = await stripe.paymentIntents.create({
      amount: task.pay_cents + taskFee(task.pay_cents),   // what the task pays, plus the service fee (10% + $1)
      currency: "usd",
      customer: acct.customer_id,
      capture_method: "manual",                  // hold now, charge when the task is confirmed
      description: `Rally task: ${task.title}`,
      metadata: { rally_task: task.id },
      automatic_payment_methods: { enabled: true },
      setup_future_usage: "on_session",          // keep the card for next time, so posting again is one tap
    });
    await db.from("tasks").update({ payment_intent_id: pi.id }).eq("id", task.id);
    return json({ client_secret: pi.client_secret, customer: acct.customer_id, ephemeral_key: ephemeral.secret, customer_session: await cardSession(acct.customer_id) });
  }

  if (body.action === "onboard") {
    const acct = await ensureAccount();
    const link = await v2("/v2/core/account_links", {
      account: acct.account_id,
      use_case: { type: "account_onboarding", account_onboarding: { configurations: ["recipient"], refresh_url: `${APP_URL}/stripe/refresh`, return_url: `${APP_URL}/stripe/done` } },
    });
    return json({ url: link.url });
  }

  return fail("unknown action");
}));
