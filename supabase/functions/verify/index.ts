// verify: the checkmark. Uses Stripe Identity, which scans the student's ID and
// matches a selfie to the ID photo. Stripe stores the images; Rally keeps only
// the outcome. The webhook (stripe-webhook) approves the verification.
import { admin, APP_URL, callerId, cors, fail, json, stripe, safe } from "../_shared/clients.ts";

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const uid = await callerId(req);
  if (!uid) return fail("sign in first", 401);
  const db = admin();

  const { data: v } = await db.from("verifications")
    .insert({ user_id: uid, status: "pending" }).select().single();

  const session = await stripe.identity.verificationSessions.create({
    type: "document",
    options: {
      document: { require_matching_selfie: true, allowed_types: ["id_card", "driving_license", "passport"] },
    },
    metadata: { rally_user: uid, rally_verification: v!.id },
    return_url: `${APP_URL}/verify?done=1`,   // where the web check sends people back to
  });
  const key = await stripe.ephemeralKeys.create(
    { verification_session: session.id },
    { apiVersion: "2024-12-18.acacia" },
  );
  return json({ session_id: session.id, ephemeral_key: key.secret, url: session.url });
}));
