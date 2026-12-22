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
// where the doer stands right now, said plainly (the pill and the task's card show this, never "next ·")
const NOW: Record<string, string> = { claimed: "yours · head over", "picked up": "you have it", "on the way": "on your way", started: "in progress" };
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
    return { status: NOW[STEPS[kind][step]] ?? STEPS[kind][step], hint: HINTS[next] ?? "", button: BUTTONS[next] ?? "next" };
  }
  if (status === "proof") return { status: "add a photo to finish", hint: `only ${posterFirst} sees the photo`, button: "submit for review" };
  if (status === "review") return { status: `waiting for ${posterFirst} to confirm`, hint: `auto-confirms in 24 hrs if ${posterFirst} doesn't answer`, button: null };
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
  if (status === "review") return { status: "needs you · check the photo and pay", hint: "auto-confirms in 24 hrs · money is held until then", button: `confirm & pay ${pay}`, needs: true };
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

/** the poster's service fee on a paid task: 10% + $1 (the same sum as task_fee_cents() in the database) */
export const taskFee = (payCents: number) => (payCents > 0 ? Math.round(payCents * 0.1) + 100 : 0);
/** under $25 a cash-out costs $2; $25 or more is free */
export const cashOutFee = (cents: number) => (cents > 0 && cents < 2500 ? 200 : 0);
