// Task steps and wording. Mirrors public.task_steps() in the database.
export type TaskKind = "pickup" | "service";
export type TaskStatus = "open" | "claimed" | "proof" | "review" | "completed" | "cancelled" | "disputed";

export const STEPS: Record<TaskKind, string[]> = {
  pickup: ["claimed", "picked up", "on the way", "delivered"],
  service: ["claimed", "started", "finished"],
};

const HINTS: Record<string, string> = {
  "picked up": "grab it from the pickup spot",
  "on the way": "head to the drop-off",
  delivered: "drop it off",
  started: "let them know you're starting",
  finished: "finish up",
};
const BUTTONS: Record<string, string> = {
  "picked up": "i picked it up",
  "on the way": "i'm on my way",
  delivered: "i delivered it",
  started: "start task",
  finished: "i'm done",
};

export type Seg = { label: string; state: "done" | "now" | "todo" };

/** Segments for the step bar: every step plus "paid" at the end. */
export function segments(kind: TaskKind, status: TaskStatus, step: number): Seg[] {
  const labels = [...STEPS[kind], "paid"];
  const n = STEPS[kind].length;
  const doneN =
    status === "claimed" ? step + 1 :
    status === "proof" ? n - 1 :
    status === "review" || status === "disputed" ? n :
    status === "completed" ? n + 1 : 0;
  const nowI = status === "completed" || status === "open" || status === "cancelled" ? -1 : doneN;
  return labels.map((label, i) => ({ label, state: i < doneN ? "done" : i === nowI ? "now" : "todo" }));
}

/** What the doer sees: status line, hint above the button, button label (null = no button). */
export function doerView(kind: TaskKind, status: TaskStatus, step: number, posterFirst: string, pay: string) {
  const next = STEPS[kind][step + 1];
  if (status === "claimed") {
    return { status: "next · " + (HINTS[next] ?? next).replace(/^grab it from the pickup spot$/, "pick it up"), hint: HINTS[next] ?? "", button: BUTTONS[next] ?? "next" };
  }
  if (status === "proof") return { status: "next · add a photo to finish", hint: `only ${posterFirst} sees the photo`, button: "submit for review" };
  if (status === "review") return { status: `waiting for ${posterFirst} to confirm`, hint: `auto-confirms in 2 hrs if ${posterFirst} doesn't answer`, button: null };
  if (status === "completed") return { status: `paid · +${pay}`, hint: "", button: null };
  if (status === "disputed") return { status: "a mod is looking at this", hint: "money stays held until it's sorted", button: null };
  return { status: "", hint: "", button: null };
}

/** What the poster sees. */
export function posterView(kind: TaskKind, status: TaskStatus, step: number, claimerFirst: string, pay: string) {
  const cur = STEPS[kind][step];
  const doing: Record<string, string> = { claimed: "heading over", "picked up": "has it", "on the way": "on the way to you", started: "working on it" };
  if (status === "open") return { status: "finding someone", hint: "", button: null, needs: false };
  if (status === "claimed" || status === "proof") return { status: `${claimerFirst} · ${doing[cur] ?? cur}`, hint: "", button: null, needs: false };
  if (status === "review") return { status: "needs you · check the photo and pay", hint: "auto-confirms in 2 hrs · money is held until then", button: `confirm & pay ${pay}`, needs: true };
  if (status === "completed") return { status: "paid · thanks for using rally", hint: "", button: null, needs: false };
  if (status === "disputed") return { status: "a mod is looking at this", hint: "", button: null, needs: false };
  return { status: "", hint: "", button: null, needs: false };
}

export const dollars = (cents: number) => "$" + (cents % 100 === 0 ? (cents / 100).toFixed(0) : (cents / 100).toFixed(2));

/** What a task pays: the dollar amount, or what they're giving instead ("pizza"). */
export function taskPay(t: { pay_cents: number; reward_text?: string | null }) { return t.pay_cents === 0 && t.reward_text ? t.reward_text : dollars(t.pay_cents); }

/** When a task with no exact time is wanted: the poster's rough answer, or "today" when they said now. */
export function roughWhen(t: { when_hint?: string | null; created_at?: string }): string {
  const h = t.when_hint;
  if (h === "tonight") return "by tonight";
  if (h === "tomorrow") { const c = t.created_at ? new Date(t.created_at) : new Date(); return c.toDateString() === new Date().toDateString() ? "tomorrow" : "today"; }
  if (h === "week") return "this week";
  if (h === "anytime") return "anytime";
  return "asap";
}

/** When a task gets the big card (the map takes the card, "now · nearby"):
 *  - it has a real place (not from anywhere), it's still open, and it isn't yours;
 *  - it's happening soon: posted for "now" (in its first 3 hours), or due in the next 2 hours (or up to half an
 *    hour late);
 *  - it's close: a 15 minute walk or less from where you are, when we know where you are.
 *  The feed shows at most two at a time (the soonest), so it never turns into a wall of maps.
 *  Hands back the label for the tag ("in 40 min · 6 min walk"), or null for a normal card. */
export function bigTask(t: { status?: string; due_at: string | null; when_hint?: string | null; created_at: string; lat: number | null; lng: number | null; location_name: string | null; from_name: string | null; poster_id: string },
  me: string | null | undefined, here: { lat: number; lng: number } | null | undefined, now = Date.now()): { soon: number; label: string } | null {
  if (t.status && t.status !== "open") return null;
  if (me && t.poster_id === me) return null;
  if (!t.location_name && !t.from_name && t.lat == null) return null;
  let soon: number;
  if (t.due_at) soon = Math.round((new Date(t.due_at).getTime() - now) / 60000);
  else if (!t.when_hint && now - new Date(t.created_at).getTime() < 3 * 3600e3) soon = 0;
  else return null;
  if (soon < -30 || soon > 120) return null;
  let walk: number | null = null;
  if (here && t.lat != null && t.lng != null) {
    const m = Math.hypot((t.lat - here.lat) * 111000, (t.lng - here.lng) * 111000 * Math.cos((here.lat * Math.PI) / 180));
    walk = Math.max(1, Math.round(m / 80));
    if (walk > 15) return null;
  }
  const when = soon <= 10 ? "now" : soon < 60 ? `in ${soon} min` : `in ${Math.round(soon / 60)} hr`;
  return { soon, label: walk == null ? when : `${when} · ${walk <= 3 ? "nearby" : `${walk} min walk`}` };
}
