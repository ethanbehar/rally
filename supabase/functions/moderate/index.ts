// moderate: works through the automod queue (public.mod_queue). The database calls this every minute while
// something is waiting. Each item gets OpenAI's free moderation check (text and photos), then:
//   clearly bad → hidden (kept for a moderator) and the person told; unsure → the moderators' queue;
//   about a minor, a threat or self-harm → admins told at once (self-harm is never just hidden: the person is sent
//   support resources). Brand-new accounts are held to a stricter line.
// Needs the secret OPENAI_API_KEY. Without it, items are marked "skipped" and only the word rules apply.
import { admin, fail, json } from "../_shared/clients.ts";

type Item = { id: number; kind: string; target_id: string; author_id: string | null; school_id: string | null; body: string | null; images: string[]; tries: number };
type Result = { flagged: boolean; categories: Record<string, boolean>; category_scores: Record<string, number> };

const BASE = Deno.env.get("SUPABASE_URL")!;
const url = (p: string) => { const [bucket, ...rest] = p.split(":"); return `${BASE}/storage/v1/object/public/${bucket}/${rest.join(":")}`; };
const LABEL: Record<string, string> = {
  "sexual": "sexual content", "sexual/minors": "content involving a minor", "harassment": "harassment", "harassment/threatening": "a threat",
  "hate": "hate", "hate/threatening": "a threat", "violence": "violence", "violence/graphic": "graphic violence", "self-harm": "self-harm",
  "self-harm/intent": "self-harm", "self-harm/instructions": "self-harm", "illicit": "something illegal", "illicit/violent": "something illegal",
};
const TARGET: Record<string, string> = { post: "post", comment: "post", event: "event", task: "task", pin: "pin", message: "message", profile: "profile", story: "profile", listing: "profile", album_photo: "album_photo" };

async function check(key: string, input: unknown): Promise<Result[]> {
  const r = await fetch("https://api.openai.com/v1/moderations", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "omni-moderation-latest", input }),
  });
  if (!r.ok) throw new Error(`moderation ${r.status}`);
  return (await r.json()).results as Result[];
}

Deno.serve(async (req) => {
  const db = admin();
  const { data: tok } = await db.from("app_secrets").select("v").eq("k", "automod_token").maybeSingle();
  if (!tok?.v || req.headers.get("x-automod-token") !== tok.v) return fail("forbidden", 403);
  const key = Deno.env.get("OPENAI_API_KEY");
  const { data: items } = await db.from("mod_queue").select("id, kind, target_id, author_id, school_id, body, images, tries").eq("status", "pending").lt("tries", 5).order("id").limit(40);
  if (!items?.length) return json({ done: 0 });
  if (!key) { await db.from("mod_queue").update({ status: "skipped", checked_at: new Date().toISOString() }).in("id", items.map((i) => i.id)); return json({ skipped: items.length }); }

  // who's brand new (stricter for their first three days)
  const authors = [...new Set(items.map((i) => i.author_id).filter(Boolean))] as string[];
  const { data: people } = await db.from("profiles").select("id, created_at, full_name").in("id", authors.length ? authors : ["00000000-0000-0000-0000-000000000000"]);
  const fresh = new Set((people ?? []).filter((p) => Date.now() - new Date(p.created_at).getTime() < 3 * 864e5).map((p) => p.id));
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.full_name as string]));
  const { data: admins } = await db.from("admins").select("user_id");

  let done = 0;
  // text-only items go together in one request; items with photos one at a time (text and photos together)
  // a post can carry a short video in place of a photo. the check reads pictures and words only, so a video's path is
  // dropped here (its words are still read); videos are NOT checked automatically and rely on reports and moderators
  for (const i of items as Item[]) i.images = (i.images ?? []).filter((p) => !/\.(mp4|mov|webm)$/i.test(p));
  const textOnly = (items as Item[]).filter((i) => !i.images?.length && i.body?.trim());
  const withPics = (items as Item[]).filter((i) => i.images?.length);
  const results = new Map<number, Result>();
  try {
    if (textOnly.length) { const rs = await check(key, textOnly.map((i) => i.body!.slice(0, 2000))); textOnly.forEach((i, k) => results.set(i.id, rs[k])); }
    for (const i of withPics) {
      const input = [...(i.body?.trim() ? [{ type: "text", text: i.body.slice(0, 2000) }] : []), ...i.images.slice(0, 4).map((p) => ({ type: "image_url", image_url: { url: url(p) } }))];
      const rs = await check(key, input);
      // with several pieces, take the worst score for each category
      const worst: Result = { flagged: rs.some((r) => r.flagged), categories: {}, category_scores: {} };
      for (const r of rs) for (const [c, v] of Object.entries(r.category_scores)) worst.category_scores[c] = Math.max(worst.category_scores[c] ?? 0, v);
      results.set(i.id, worst);
    }
  } catch (e) {
    // the check was busy or down: try again next minute (up to five times), the word rules already ran
    await db.from("mod_queue").update({ tries: (items[0] as Item).tries + 1 }).in("id", items.filter((i) => !results.has(i.id)).map((i) => i.id));
    if (!results.size) return json({ error: String(e) }, 200);
  }

  for (const i of items as Item[]) {
    const r = results.get(i.id);
    if (!r) continue;
    const s = r.category_scores ?? {};
    const top = Object.entries(s).sort((a, b) => b[1] - a[1]);
    const cats = top.filter(([, v]) => v >= 0.4).map(([c]) => c);
    const strict = i.author_id ? fresh.has(i.author_id) : false;
    const minor = (s["sexual/minors"] ?? 0) >= 0.3;
    const selfHarm = Math.max(s["self-harm/intent"] ?? 0, s["self-harm/instructions"] ?? 0, s["self-harm"] ?? 0) >= 0.5;
    const threat = Math.max(s["harassment/threatening"] ?? 0, s["hate/threatening"] ?? 0, s["violence"] ?? 0) >= 0.7;
    const worst = top[0]?.[1] ?? 0;
    let status: "ok" | "review" | "hidden" | "alert" = "ok";
    if (minor || threat) status = "alert";
    else if (selfHarm) status = "alert";
    else if (worst >= (strict ? 0.6 : 0.85)) status = "hidden";
    else if (r.flagged || worst >= (strict ? 0.35 : 0.5)) status = "review";

    const what = LABEL[top[0]?.[0] ?? ""] ?? "something that breaks the rules";
    if ((status === "hidden" || (status === "alert" && !selfHarm))) {
      await db.rpc("mod_hide", { kind: i.kind, target: i.target_id });
      if (i.author_id) await db.rpc("notify", { uid: i.author_id, k: "automod", t: "we hid something you posted", l: null, b: `it looked like ${what}. a moderator will take a look, and it comes back if it was a mistake.` });
    }
    if (status !== "ok") {
      // into the moderators' queue (comments are filed against what they're on)
      const tt = TARGET[i.kind] ?? "post";
      let tid = i.target_id;
      if (i.kind === "comment") { const { data: cm } = await db.from("comments").select("target_type, target_id").eq("id", i.target_id).maybeSingle(); if (cm) { tid = cm.target_id; } }
      if (i.kind === "story" || i.kind === "listing") tid = i.author_id ?? tid;
      await db.from("reports").insert({ reporter_id: null, target_type: i.kind === "comment" ? "post" : tt, target_id: tid, reason: "other", details: `automod · ${status} · ${cats.map((c) => LABEL[c] ?? c).join(", ") || what}${i.body ? " · " + i.body.slice(0, 200) : ""}` });
    }
    if (status === "alert") {
      const who = (i.author_id && nameOf.get(i.author_id)) || "someone";
      for (const a of admins ?? []) await db.rpc("notify", { uid: a.user_id, k: "team", t: selfHarm ? `check in on ${who}` : `automod: ${what}`, l: "/admin?tab=reports", b: selfHarm ? "something they posted reads like self-harm. it's still up." : `from ${who}. it's hidden until someone looks.` });
      if (selfHarm && i.author_id) await db.rpc("notify", { uid: i.author_id, k: "support", t: "you're not alone", l: "/support", b: "if you're going through something, you can call or text 988 any time, or reach your campus counseling center." });
    }
    await db.from("mod_queue").update({ status, categories: cats, top_score: worst, checked_at: new Date().toISOString() }).eq("id", i.id);
    done++;
  }
  return json({ done });
});
