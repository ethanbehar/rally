// Shared clients for Rally edge functions (Deno).
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

/** Service-role client: bypasses RLS. Only use after checking who is calling. */
export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

/** Client acting as the signed-in caller, so RLS and auth.uid() apply. */
export function asCaller(req: Request): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
}

export async function callerId(req: Request): Promise<string | null> {
  const { data } = await asCaller(req).auth.getUser();
  return data.user?.id ?? null;
}

export const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2024-12-18.acacia",
  httpClient: Stripe.createFetchHttpClient(),
});

export const APP_URL = Deno.env.get("APP_URL") ?? "https://example.com";

/**
 * Wraps a handler so a thrown error (usually from Stripe) comes back as a readable message with the
 * CORS headers on it. Without this the browser only sees "failed to send a request".
 */
export function safe(handler: (req: Request) => Promise<Response>): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      return await handler(req);
    } catch (e) {
      console.error(e);
      const raw = e instanceof Error ? e.message : String(e);
      return fail(raw.replace(/sk_(test|live)_[A-Za-z0-9*]+/g, "the stripe key").slice(0, 300), 500);
    }
  };
}
