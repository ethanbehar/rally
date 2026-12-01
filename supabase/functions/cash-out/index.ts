// cash-out: move a user's Rally balance to their bank or debit card.
// The database decides whether they may (verified, enough balance, $5 minimum)
// by recording the payout as the caller; this function then sends the money.
import { admin, asCaller, callerId, cors, fail, json, stripe, safe } from "../_shared/clients.ts";

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const uid = await callerId(req);
  if (!uid) return fail("sign in first", 401);
  const { amount_cents, instant } = await req.json().catch(() => ({}));
  const db = admin();

  const { data: acct } = await db.from("stripe_accounts").select("*").eq("user_id", uid).maybeSingle();
  if (!acct?.account_id || !acct.payouts_enabled) return json({ needs_onboarding: true });

  // runs as the caller so request_payout's checks (verified, balance) apply to them
  const { data: payoutId, error } = await asCaller(req).rpc("request_payout", { amount_cents, instant: !!instant });
  if (error) return fail(error.message.replace(/^.*?: /, ""));

  const { data: p } = await db.from("payouts").select("*").eq("id", payoutId).single();
  try {
    const transfer = await stripe.transfers.create({
      amount: p!.amount_cents - p!.fee_cents,
      currency: "usd",
      destination: acct.account_id,
      metadata: { rally_payout: p!.id },
    });
    if (instant) {
      await stripe.payouts.create({ amount: p!.amount_cents - p!.fee_cents, currency: "usd", method: "instant" },
        { stripeAccount: acct.account_id });
    }
    await db.from("payouts").update({ status: "paid", stripe_transfer_id: transfer.id }).eq("id", p!.id);
    return json({ ok: true, payout_id: p!.id });
  } catch (e) {
    // give the money back to their Rally balance
    await db.from("payouts").update({ status: "failed" }).eq("id", p!.id);
    await db.from("ledger_entries").insert({ user_id: uid, amount_cents: p!.amount_cents, kind: "adjustment", note: "cash out failed, returned" });
    return fail("the bank didn't accept it · your balance is unchanged", 502);
  }
}));
