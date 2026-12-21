import { pol, polished } from "@/lib/frost";
// Tapping a task opens this from the bottom: a strip of the map with where it is, who's asking, the pay, what's
// involved, and the two things you'd do: claim it, or ask the poster something privately first.
import { aboutMins } from "@/lib/format";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { MapWindow } from "@/components/MiniMap";
import { Avatar, Row, Sheet, T, useToast } from "@/components/ui";
import { BUSY_LINE, useBusyOnTask, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { firstName, when } from "@/lib/format";
import { placed } from "@/lib/places";
import { friendlyError } from "@/lib/supabase";
import { taskPay, roughWhen } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";

let opener: ((t: any) => void) | null = null;
export const openTaskPreview = (t: any) => (opener ? opener(t) : router.push(`/task/${t.id}`));

export function TaskPreviewHost() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const busyOnTask = useBusyOnTask();
  const [t, setT] = useState<any | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => { opener = setT; return () => { opener = null; }; }, []);
  if (!t) return null;
  const mine = t.poster_id === me.data?.id;
  const name = t.poster?.full_name ?? "someone";
  const where = placed(t, t.location_name, t.from_name);
  const spot = where.lat && where.lng ? { lat: where.lat, lng: where.lng } : null;
  const reward = t.pay_cents === 0 && t.reward_text;
  const close = () => setT(null);
  const ask = async () => {
    setAsking(true);
    try { const id = await api.startDm(t.poster_id, t.id); close(); router.push(`/chat/${id}`); } catch (e) { toast(friendlyError(e)); } finally { setAsking(false); }
  };
  return (
    <Sheet open onClose={close}>
      {/* the map, with the task's spot on it */}
      {!spot && !t.location_name && !t.from_name ? (
        <View style={{ height: 44, borderRadius: rad.md, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: c.blue }}>
          <Icon name="globe" size={14} color={c.ink} /><T size={13} weight="bold">from anywhere</T><T size={12.5} color={c.muted2}>· no need to meet up</T>
        </View>
      ) : (
      <Pressable accessibilityLabel="See this task on the map" onPress={() => { close(); router.push(`/map?task=${t.id}`); }} style={{ height: 150, borderRadius: rad.lg, overflow: "hidden" }}>
        <MapWindow place={t.location_name ?? t.from_name ?? t.title} kind={t.kind} label={t.kind === "pickup" ? t.from_name : t.location_name} to={t.kind === "pickup" ? t.to_name : null} at={spot} strip={150} price={taskPay(t)} who={{ name, path: t.poster?.avatar_path ?? null }} />
      </Pressable>
      )}
      <Row gap={8}>
        <Pressable onPress={() => { close(); router.push(`/u/${t.poster_id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
          <Avatar name={name} path={t.poster?.avatar_path} size={32} />
          <T size={14.5} weight="bold" asis lines={1}>{name}</T>
        </Pressable>
      </Row>
      <Row style={{ alignItems: "flex-start" }}>
        <T size={22} weight="display" asis style={{ flex: 1, lineHeight: 26 }}>{t.title}</T>
        {reward ? (
          <View style={{ alignItems: "flex-end", maxWidth: "40%" }}><T size={11.5} weight="bold" color={c.muted2}>paid in</T><T size={16} weight="black" color={c.money} asis style={{ textAlign: "right" }}>{t.reward_text}</T></View>
        ) : <T size={26} weight="display" color={c.money}>{taskPay(t)}</T>}
      </Row>
      {/* details one per line with the icon down the left edge: the eye runs straight down instead of reading across
          (docs/DESIGN.md §12). feed cards keep one short line; anything you opened to read gets the stack. */}
      <View style={{ gap: 7 }}>
        <Row gap={9}><Icon name="cal" size={15} color={c.muted2} /><T size={14} weight="semi" asis>{t.due_at ? when(t.due_at) : roughWhen(t)}</T></Row>
        {t.location_name || t.from_name ? <Row gap={9}><Icon name="pin" size={15} color={c.muted2} /><T size={14} weight="semi" asis lines={1} style={{ flex: 1 }}>{t.kind === "pickup" && t.from_name ? `${t.from_name} → ${t.to_name ?? ""}` : t.location_name}</T></Row> : null}
        {t.est_minutes ? <Row gap={9}><Icon name="clock" size={15} color={c.muted2} /><T size={14} weight="semi">{aboutMins(t.est_minutes)}</T></Row> : null}
      </View>
      {t.details ? <T size={14.5} asis>{String(t.details).replace(/==|\*\*/g, "")}</T> : null}
      {mine ? (
        <Pressable onPress={() => { close(); router.push(`/task/${t.id}`); }} style={{ height: 44, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={15} weight="bold">yours · open it</T></Pressable>
      ) : (
        <Row gap={8}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busyOnTask }} onPress={() => { if (busyOnTask) { toast(BUSY_LINE); return; } close(); router.push(`/task/${t.id}?claim=1`); }} style={({ pressed }) => ({ opacity: busyOnTask ? 0.4 : 1, flex: 1, height: 44, borderRadius: rad.md, ...pol(c, pressed ? fx.inkDeep : c.ink), flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" })}>
            <Icon name="hand" size={15} color={c.bg} stroke={2.4} /><T size={15.5} weight="bold" color={c.bg}>claim</T>
          </Pressable>
          <Pressable accessibilityLabel={`Ask ${firstName(name)} a question`} disabled={asking} onPress={ask} style={({ pressed }) => ({ height: 50, paddingHorizontal: 16, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
            <Icon name="ask" size={16} color={c.ink} /><T size={14.5} weight="bold" asis>ask {firstName(name)}</T>
          </Pressable>
        </Row>
      )}
    </Sheet>
  );
}
