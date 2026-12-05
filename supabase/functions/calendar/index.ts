// calendar: a live calendar feed for one person, so Apple or Google Calendar can subscribe to it and keep it current.
// The address carries a private token (profiles.calendar_token); anyone with the link sees that person's saved
// events, events they host, and tasks with a time. Making a new link (from the app) turns the old one off.
import { admin } from "../_shared/clients.ts";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
const esc = (x: string) => x.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
// long lines fold at 75 characters, as calendars expect
const fold = (l: string) => { const out: string[] = []; for (let i = 0; i < l.length; i += 73) out.push((i ? " " : "") + l.slice(i, i + 73)); return out.join("\r\n"); };

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[a-f0-9]{32}$/.test(t)) return new Response("not found", { status: 404 });
  const db = admin();
  const { data: p } = await db.from("profiles").select("id").eq("calendar_token", t).is("deleted_at", null).maybeSingle();
  if (!p) return new Response("not found", { status: 404 });
  const me = p.id as string;
  const from = new Date(Date.now() - 30 * 864e5).toISOString(), to = new Date(Date.now() + 180 * 864e5).toISOString();
  const [rs, hosted, tasks] = await Promise.all([
    db.from("event_rsvps").select("status, event:events(id, title, description, starts_at, ends_at, location_name, status)").eq("user_id", me).neq("status", "not_going"),
    db.from("events").select("id, title, description, starts_at, ends_at, location_name, status").eq("created_by", me).gte("starts_at", from).lte("starts_at", to),
    db.from("tasks").select("id, title, due_at, location_name, status").or(`poster_id.eq.${me},claimer_id.eq.${me}`).in("status", ["open", "claimed", "proof", "review"]).not("due_at", "is", null),
  ]);
  const ev = new Map<string, any>();
  for (const e of hosted.data ?? []) ev.set(e.id, e);
  for (const r of (rs.data ?? []) as any[]) if (r.event && !ev.has(r.event.id)) ev.set(r.event.id, r.event);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//rally//calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:rally", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  const now = stamp(new Date());
  for (const e of ev.values()) {
    if (!e.starts_at || e.starts_at < from || e.starts_at > to) continue;
    const st = new Date(e.starts_at), en = e.ends_at ? new Date(e.ends_at) : new Date(st.getTime() + 36e5);
    lines.push("BEGIN:VEVENT", `UID:e-${e.id}@rallyu.app`, `DTSTAMP:${now}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(en)}`,
      fold(`SUMMARY:${esc(e.title ?? "event")}`), ...(e.location_name ? [fold(`LOCATION:${esc(e.location_name)}`)] : []),
      fold(`DESCRIPTION:${esc((e.description ?? "").slice(0, 600))}${e.description ? "\\n\\n" : ""}https://rallyu.app/event/${e.id}`),
      `URL:https://rallyu.app/event/${e.id}`, ...(e.status === "cancelled" ? ["STATUS:CANCELLED"] : []), "END:VEVENT");
  }
  for (const k of (tasks.data ?? []) as any[]) {
    const st = new Date(k.due_at);
    lines.push("BEGIN:VEVENT", `UID:t-${k.id}@rallyu.app`, `DTSTAMP:${now}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(new Date(st.getTime() + 30 * 6e4))}`,
      fold(`SUMMARY:${esc("task: " + (k.title ?? ""))}`), ...(k.location_name ? [fold(`LOCATION:${esc(k.location_name)}`)] : []), `URL:https://rallyu.app/task/${k.id}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900", "Content-Disposition": 'inline; filename="rally.ics"' } });
});
