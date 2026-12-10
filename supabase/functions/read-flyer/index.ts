// read-flyer: a photo of a flyer in, what it says out (title, day, time, place, host), so "let's go to this" can
// find the event on Rally or start one. Only signed-in students; the photo must already be in Rally's media bucket.
// Needs the secret OPENAI_API_KEY; without it this answers { ok: false } and the app falls back to a plain tip.
import { callerId, cors, fail, json, safe } from "../_shared/clients.ts";

const BASE = Deno.env.get("SUPABASE_URL")!;

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await callerId(req))) return fail("sign in first", 401);
  const { path, today } = await req.json().catch(() => ({ path: "" }));
  if (typeof path !== "string" || !/^[\w\-/.]{3,200}$/.test(path) || path.includes("..")) return fail("no photo");
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return json({ ok: false });
  const image = `${BASE}/storage/v1/object/public/media/${path}`;
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini", temperature: 0, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You read event flyers. Reply with JSON only: {\"is_flyer\": boolean, \"title\": string|null, \"date\": \"YYYY-MM-DD\"|null, \"time\": \"HH:MM\" (24h)|null, \"place\": string|null, \"host\": string|null, \"details\": string|null}. Use the event's own name for title, under 80 characters. Pick the next date on or after today if the year is missing. details: one short line of anything notable (free food, price, sign-up link). Use null for anything not on the flyer." },
        { role: "user", content: [{ type: "text", text: `Today is ${typeof today === "string" ? today.slice(0, 10) : new Date().toISOString().slice(0, 10)}.` }, { type: "image_url", image_url: { url: image, detail: "low" } }] },
      ],
    }),
  });
  if (!r.ok) return json({ ok: false });
  try {
    const out = JSON.parse((await r.json()).choices[0].message.content);
    const s = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
    return json({
      ok: !!out.is_flyer, title: s(out.title, 80), place: s(out.place, 80), host: s(out.host, 60), details: s(out.details, 200),
      date: typeof out.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(out.date) ? out.date : null,
      time: typeof out.time === "string" && /^\d{2}:\d{2}$/.test(out.time) ? out.time : null,
    });
  } catch { return json({ ok: false }); }
}));
