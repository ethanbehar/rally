import { pol } from "@/lib/frost";
// The button beside the bell: everything you have out right now (tasks waiting on someone, events you're putting
// on, pins still up, this week's posts), one tap from anywhere on home. Saved events are on your calendar instead.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Sheet, T, useToast } from "@/components/ui";
import { HINTS } from "@/components/compose/When";
import { friendlyError } from "@/lib/supabase";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { useColors, rad, fx } from "@/lib/theme";

const TASK_STATUS: Record<string, string> = { open: "waiting for someone", claimed: "someone's on it", proof: "they say it's done · check it", review: "check it's done", disputed: "being sorted out" };

type OutTask = Awaited<ReturnType<typeof api.myOut>>["tasks"][number];

/** One task you posted, with what its own page had: what's held, where it's at, how long it stays up (and making it
 *  longer), edit and cancel. The page is still there behind "open". */
function TaskOut({ t, go, done }: { t: OutTask; go: (to: string) => void; done: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast(ok); done(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const open = t.status === "open";
  const left = open && t.expires_at ? new Date(t.expires_at).getTime() - Date.now() : null;
  const leftText = left === null ? null : left < 3600e3 ? "comes down within the hour" : left < 36 * 3600e3 ? `comes down in about ${Math.round(left / 3600e3)} hours` : `comes down in ${Math.round(left / 86400e3)} days`;
  const pay = t.pay_cents ? `$${Math.round(t.pay_cents / 100)} held` : t.reward ? `for ${t.reward}` : null;
  const btn = (label: string, onPress: () => void, icon?: IconName) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.edge, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}>
      {icon ? <Icon name={icon} size={13} color={c.ink} /> : null}<T size={13} weight="semi">{label}</T>
    </Pressable>
  );
  return (
    <View style={{ padding: 14, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.sage, alignItems: "center", justifyContent: "center" }}><Icon name="dollar" size={16} color={c.sageInk} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={16} weight="semi" asis lines={2}>{t.title}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: open ? c.alert : c.sageInk }} />
            <T size={12.5} color={c.muted2} lines={1}>{TASK_STATUS[t.status] ?? t.status}{pay ? ` · ${pay}` : ""}</T>
          </View>
        </View>
      </View>
      {open ? (
        <View style={{ gap: 6 }}>
          <T size={12.5} color={c.muted2}>{leftText ?? "still open"} if no one claims it · need longer?</T>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {HINTS.map(([k, label]) => {
              const on = t.when_hint === k;
              return (
                <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} disabled={busy} onPress={() => run(() => api.extendTask(t.id, k), `it's up ${k === "week" ? "through this week" : k === "anytime" ? "for two weeks" : "through " + label}`)}
                  style={({ pressed }) => ({ flex: 1, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, on ? c.sage : pressed ? c.press : c.soft)})}>
                  <T size={12} weight={on ? "semi" : "body"} color={on ? c.sageInk : c.ink} lines={1}>{label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {open ? btn("edit", () => go(`/edit?kind=task&id=${t.id}`), "edit") : null}
        {open ? btn("cancel", () => run(() => api.cancelTask(t.id), "cancelled · your hold is released"), "close") : null}
        {/* an open task's page is this list, so "open" is only for one that's under way (proof, chat, paying) */}
        {open ? null : btn("open", () => go(`/task/${t.id}`), "open")}
      </View>
    </View>
  );
}

export function YourStuffButton({ ink }: { ink: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["myOut"], queryFn: api.myOut, staleTime: 30_000 });
  const qc = useQueryClient();
  const refresh = () => { q.refetch(); for (const k of ["activeTasks", "feed"]) qc.invalidateQueries({ queryKey: [k] }); };
  const d = q.data;
  const n = d ? d.tasks.length + d.events.length + d.pins.length + d.posts.length : 0;
  const go = (to: string) => { setOpen(false); setTimeout(() => router.push(to as never), 200); };
  const row = (key: string, icon: IconName, tint: { bg: string; ink: string }, title: string, sub: string, to: string) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => go(to)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint.bg, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={16} color={tint.ink} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="semi" asis lines={1}>{title}</T>
        <T size={12.5} color={c.muted2} lines={1}>{sub}</T>
      </View>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
  const when = (iso: string) => new Date(iso).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase();
  return (
    <>
      <Pressable accessibilityLabel={n ? `What you have out, ${n}` : "What you have out"} onPress={() => { q.refetch(); setOpen(true); }} hitSlop={10} style={{ padding: 6 }}>
        <Icon name="layers" size={23} color={ink ? c.ink : fx.cream} />
        {n ? <View style={{ position: "absolute", top: 0, right: -2, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: ink ? c.ink : fx.cream, alignItems: "center", justifyContent: "center" }}><T size={10} weight="semi" color={ink ? c.bg : c.ink}>{n > 9 ? "9+" : n}</T></View> : null}
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="what you have out" sub="saved events are on your calendar" max="94%">
        <YourStuffList go={go} />
      </Sheet>
    </>
  );
}

/** Everything you have out, as a list: the popup beside the bell, and your own task's page (that task first). */
export function YourStuffList({ go, focus }: { go: (to: string) => void; focus?: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["myOut"], queryFn: api.myOut, staleTime: 30_000 });
  const qc = useQueryClient();
  const refresh = () => { q.refetch(); for (const k of ["activeTasks", "feed"]) qc.invalidateQueries({ queryKey: [k] }); };
  const raw = q.data;
  const d = raw && focus ? { ...raw, tasks: [...raw.tasks.filter((t) => t.id === focus), ...raw.tasks.filter((t) => t.id !== focus)] } : raw;
  const n = d ? d.tasks.length + d.events.length + d.pins.length + d.posts.length : 0;
  const row = (key: string, icon: IconName, tint: { bg: string; ink: string }, title: string, sub: string, to: string) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => go(to)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint.bg, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={16} color={tint.ink} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="semi" asis lines={1}>{title}</T>
        <T size={12.5} color={c.muted2} lines={1}>{sub}</T>
      </View>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
  const when = (iso: string) => new Date(iso).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase();
  return (
    <>
        {!d ? <T size={14} color={c.muted2}>loading</T> : !n ? (
          <View style={{ paddingVertical: 18, gap: 4, alignItems: "center" }}>
            <T size={15} weight="semi">nothing out right now</T>
            <T size={13} color={c.muted2} center>tasks, events, pins and posts you put up show here</T>
          </View>
        ) : (
          <View style={{ gap: 2 }}>
            {d.tasks.length ? <View style={{ gap: 8, marginBottom: 6 }}>{d.tasks.map((t) => <TaskOut key={t.id} t={t} go={go} done={refresh} />)}</View> : null}
            {d.events.map((e) => row("e" + e.id, "star", { bg: c.pink, ink: c.pinkInk }, e.title, `${when(e.starts_at)}${e.location_name ? ` · ${e.location_name}` : ""}`, `/event/${e.id}`))}
            {d.pins.map((p) => row("p" + p.id, "pin", { bg: c.butter, ink: c.butterInk }, p.body, p.expires_at ? `up till ${new Date(p.expires_at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase()}` : "up until it's resolved", "/map"))}
            {d.posts.map((p) => row("x" + p.id, "chat", { bg: c.blue, ink: c.blueInk }, p.title ?? p.body ?? "your post", `${p.tag ? api.postTagLabel(p.tag) + " · " : ""}${ago(p.created_at)}`, `/post/${p.id}`))}
          </View>
        )}
    </>
  );
}
