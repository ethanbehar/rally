// The officer workspace: one place inside a club where the e-board runs it. Officers only (every function checks).
import { supabase } from "../supabase";
import { check } from "./core";

export type WsTask = { id: string; org_id: string; title: string; due_on: string | null; done: boolean; owner_id: string | null; owner: string | null; owner_path: string | null; event_id: string | null; event: string | null; note_id: string | null; mine: boolean; club?: string; /** which column it's in */ stage: WsTaskStage; done_at?: string | null };
export type WsTaskStage = "todo" | "doing" | "done";
export type WsStarKind = "task" | "question" | "event" | "member" | "money" | "note" | "content";
export type WsStar = { kind: WsStarKind; id: string; title: string; sub: string };
export type WsHome = {
  org: { id: string; name: string; logo_path: string | null; color: string | null; initials: string; pinned_post_id: string | null }; role: "owner" | "officer"; members_total: number;
  today: { tasks_due: number; unpaid: number; requests: number; content_due: number; rsvp_closes: { title: string; at: string } | null };
  event: { id: string; title: string; starts_at: string; capacity: number | null; going: number; check_done: number; check_total: number } | null;
  last_event: { id: string; title: string; starts_at: string; going: number; came: number; stars: number | null } | null;
  tasks: { mine: WsTask[]; mine_n: number; open_n: number; overdue_n: number };
  members: { total: number; new_week: number; inactive: number };
  money: { dues: { id: string; title: string; amount_cents: number; paid: number; unpaid: number } | null; income: number; expense: number; left: number };
  announcement: { id: string; title: string; at: string; seen: number; of: number; pinned: boolean | null } | null;
  poll: { id: string; thread_id: string; question: string; closes_at: string | null; voters: number } | null;
  content: { id: string; title: string; kind: string; due_on: string; left: number } | null;
  stats: { since: string; members: number; events: number; avg_came: number; income: number; expense: number };
};
export type WsEvent = { id: string; title: string; starts_at: string; location_name: string | null; capacity: number | null; signups_close_at: string | null; signup_required: boolean; ticket_cents: number; checkin_open: boolean; past: boolean; going: number; saved: number; came: number; stars: number | null; check_done: number; check_total: number };
export type WsStage = "interested" | "once" | "regular" | "officer";
export type WsMember = { id: string; full_name: string; avatar_path: string | null; role: "member" | "officer" | "owner"; title: string | null; joined_at: string; paid: boolean | null; attended: number; last_seen: string | null; stage: WsStage; stage_manual: boolean };
export type WsLedger = { id: string; kind: "income" | "expense"; amount_cents: number; category: string; note: string | null; receipt_path: string | null; on_date: string; status: "recorded" | "requested" | "approved" | "denied" | /* paid through rally: it counts itself */ "auto"; paid_by: string | null; paid_by_id?: string | null; event: string | null; event_id?: string | null; /** approved, and they haven't had it back */ owed?: boolean; paid_back_at?: string | null };
export type WsMoney = { since: string; dues: { id: string; title: string; amount_cents: number; due_at: string | null; paid: number; of: number }[]; ledger: WsLedger[]; income: number; expense: number; tickets: { event: string; paid: number; owed: number }[]; treasurer: boolean; auto?: { id: string; title: string; category: string; on_date: string; cents: number; n: number; event_id: string | null }[]; auto_on?: boolean; start_cents?: number; budgets?: { sem: string; category: string; cents: number }[] };
export type WsNote = { id: string; event_id?: string | null; kind: string; title: string; body: string; decisions: string | null; held_on: string; attendees: string[]; attendee_ids: string[]; by: string | null; actions: WsTask[] };
export type WsContent = { id: string; title: string; kind: "post" | "story" | "flyer" | "reel"; due_on: string; posted: boolean; event_id: string | null; event: string | null; owner: string | null };
export type WsCal = { kind: "event" | "meeting" | "content" | "task"; id: string; title: string; day: string; at?: string; done?: boolean };
export type WsHit = { kind: "member" | "event" | "task" | "note" | "expense"; id: string; title: string; sub: string };
export type WsTemplate = { id: string; name: string; items: { t: string; d: number }[]; own: boolean };
export type WsClub = { id: string; name: string; logo_path: string | null; color: string | null; initials: string; needs: boolean };
export type WsMine = { clubs: WsClub[]; tasks: WsTask[]; events: { id: string; org_id: string; club: string; title: string; starts_at: string; going: number; check_done: number; check_total: number }[]; announcements: { id: string; org_id: string; club: string; title: string; at: string; seen: number; of: number }[] };

const rpc = async <T,>(fn: string, args: Record<string, unknown> = {}) => check(await supabase.rpc(fn, args)) as T;
export const wsHome = (o: string) => rpc<WsHome>("ws_home", { o });
export const wsMine = () => rpc<WsMine>("ws_mine");
export const wsTasks = (o: string) => rpc<WsTask[]>("ws_tasks", { o });
export const wsTaskSave = (o: string, patch: Record<string, unknown>) => rpc<WsTask>("ws_task_save", { o, patch });
export const wsTaskDone = (task: string, done: boolean) => rpc<void>("ws_task_done", { task, done });
/** into a column, and that column in this order */
export const wsTaskMove = (o: string, task: string, stage: WsTaskStage, ids?: string[]) => rpc<void>("ws_task_move", { o, task, to_stage: stage, ids: ids ?? null });
export const wsStars = (o: string) => rpc<WsStar[]>("ws_stars", { o });
export const wsStar = (o: string, k: WsStarKind, x: string, on: boolean) => rpc<void>("ws_star", { o, k, x, is_on: on });
/** whether the club has a photos channel */
export const wsPhotos = (o: string, on: boolean) => rpc<void>("ws_photos", { o, is_on: on });
export const wsQuestionHandled = (q: string, on: boolean) => rpc<void>("ws_question_handled", { q, is_on: on });
export const wsTaskRemove = (task: string) => rpc<void>("ws_task_remove", { task });
export const wsTemplates = (o: string) => rpc<WsTemplate[]>("ws_templates", { o });
export const wsTemplateSave = (o: string, name: string, items: { t: string; d: number }[]) => rpc<string>("ws_template_save", { o, name, items });
export const wsApplyTemplate = (ev: string, template: string) => rpc<number>("ws_apply_template", { ev, template });
export const wsEvents = (o: string) => rpc<WsEvent[]>("ws_events", { o });
export const wsMembers = (o: string) => rpc<WsMember[]>("ws_members", { o });
export const wsSetStage = (o: string, u: string, stage: WsStage | "") => rpc<void>("ws_set_stage", { o, u, stage });
export const wsMessage = (o: string, who: string[], body: string) => rpc<number>("ws_message", { o, who, body });
export const wsPin = (o: string, post: string | null) => rpc<void>("ws_pin", { o, post });
export const wsPassOn = (o: string, to_user: string) => rpc<void>("ws_pass_on", { o, to_user });
export const wsMoney = (o: string) => rpc<WsMoney>("ws_money", { o });
export const wsLedgerSave = (o: string, patch: Record<string, unknown>) => rpc<string>("ws_ledger_save", { o, patch });
export const wsLedgerDecide = (entry: string, ok: boolean) => rpc<void>("ws_ledger_decide", { entry, ok });
export const wsLedgerRemove = (entry: string) => rpc<void>("ws_ledger_remove", { entry });
export const wsExport = (o: string) => rpc<Record<"members" | "dues" | "budget" | "attendance", Record<string, unknown>[]>>("ws_export", { o });
export const wsNotes = (o: string) => rpc<WsNote[]>("ws_notes", { o });
export const wsNoteSave = (o: string, patch: Record<string, unknown>) => rpc<string>("ws_note_save", { o, patch });
export const wsContent = (o: string) => rpc<WsContent[]>("ws_content", { o });
export const wsContentSave = (o: string, patch: Record<string, unknown>) => rpc<string>("ws_content_save", { o, patch });
export const wsCalendar = (o: string) => rpc<WsCal[]>("ws_calendar", { o });
export const wsSearch = (o: string, q: string) => rpc<WsHit[]>("ws_search", { o, q });
export const wsPoll = (o: string, v: { question: string; options: string[]; multi: boolean; anonymous: boolean; closes_at: string | null }) => rpc<string>("ws_poll", { o, ...v });

/** rows -> a CSV with a header row */
export const toCsv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]); const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  return [cols.map(esc).join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
};
export type WsLog = { id: number; area: string; did: string; what: string | null; at: string; who: string | null; name: string | null; avatar: string | null };
/** who did what, fifty at a time, newest first */
export const wsLog = (o: string, kind: string | null, before: number | null) => rpc<WsLog[]>("ws_log", { o, kind, before });

/** a block on the dashboard's today page, or on an event being planned. the ones with more than an id and a kind are the officers' own */
export type WsOwnKind = "sheet" | "links" | "embed" | "note" | "photo" | "countdown" | "goal";
export type WsTable = { cols: string[]; rows: string[][] };
export type WsBlock = { id: string; kind: string; /** which column it's in on a computer */ c?: number; title?: string; links?: { title: string; url: string }[]; url?: string; size?: "small" | "medium" | "tall"; body?: string; img?: string; date?: string; have?: number; want?: number; money?: boolean; table?: WsTable };
export const wsDash = (o: string, ev?: string) => rpc<WsBlock[] | null>("ws_dash", { o, ev: ev ?? null });
export const wsDashSave = (o: string, blocks: WsBlock[], ev?: string) => rpc<void>("ws_dash_save", { o, blocks, ev: ev ?? null });
export const wsMoneySet = (o: string, patch: { start_cents?: number; auto?: boolean }) => rpc<void>("ws_money_set", { o, patch });
export const wsBudgetSet = (o: string, sem: string, cat: string, cents: number) => rpc<void>("ws_budget_set", { o, sem, cat, cents });
export const wsPaidBack = (o: string, ids: string[], on: boolean) => rpc<void>("ws_paid_back", { o, ids, is_on: on });
