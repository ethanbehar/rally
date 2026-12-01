import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Animated, Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, BANNERS, Card, Hero, Loading, Row, T, TabIn, VerifiedBadge, useToast } from "@/components/ui";
import { useBalance, useClassBlocks, useLedger, useMe, useMyOrgs, useMyWeek } from "@/hooks/data";
import { clock } from "@/lib/format";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { onNavScroll } from "@/lib/nav";
import { usePull } from "@/components/gestures";
import { useColors } from "@/lib/theme";
import { minLabel } from "../schedule";

const DAY = 864e5;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const range = (a: Date, b: Date) => `${a.toLocaleDateString("en", { month: "short", day: "numeric" })} – ${b.toLocaleDateString("en", a.getMonth() === b.getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}`.toLowerCase();

function SoftButton({ label, icon, onPress, flex }: { label?: string; icon?: Parameters<typeof Icon>[0]["name"]; onPress: () => void; flex?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? icon} onPress={onPress} style={({ pressed }) => ({ flex: flex ? 1 : undefined, minWidth: 36, height: 36, paddingHorizontal: label ? 14 : 0, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      {icon ? <Icon name={icon} size={17} color={c.ink} /> : <T size={14} weight="bold">{label}</T>}
    </Pressable>
  );
}

export default function You() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const orgs = useMyOrgs();
  const week = useMyWeek();
  const classes = useClassBlocks();
  const pull = usePull(() => Promise.all([me.refetch(), bal.refetch(), week.refetch()]), 6);
  const [offset, setOffset] = useState(0);            // which 3-day window of the two weeks is showing
  const today = useMemo(() => startOfDay(new Date()), []);
  if (!me.data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const p = me.data;
  const pills = [p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p.major, p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const lastEarned = ((ledger.data ?? []) as any[]).find((l) => l.amount_cents > 0);
  const days = [0, 1, 2].map((i) => new Date(today.getTime() + (offset + i) * DAY));
  const itemsOn = (d: Date) => (week.data ?? []).filter((w) => startOfDay(new Date(w.at)).getTime() === d.getTime());

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
    <View style={{ flex: 1 }} {...pull.touch}>
    {pull.note}
    <Animated.View style={{ flex: 1, transform: [{ translateY: pull.y }] }}>
    <ScrollView style={[{ flex: 1 }, { overscrollBehavior: "none" } as object]} showsVerticalScrollIndicator={false} onScroll={(e) => { pull.onScroll(e); onNavScroll(e); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 200 }}>
      <Hero height={112} photo={publicUrl("media", p.banner_path) ?? BANNERS.profile}>
        <Row style={{ justifyContent: "flex-end" }} gap={4}>
          <Pressable accessibilityLabel={p.banner_path ? "Change your banner photo" : "Add a banner photo"} hitSlop={8} onPress={async () => {
            try {
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.85 });
              if (r.canceled) return;
              await api.updateMe({ banner_path: await uploadImage("media", r.assets[0].uri, "banners") });
              await qc.invalidateQueries({ queryKey: ["me"] }); toast("banner updated");
            } catch (e) { toast(friendlyError(e)); }
          }} style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: "rgba(255,251,242,0.28)", flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Icon name="camera" size={13} color="#FFFBF2" /><T size={12} weight="bold" color="#FFFBF2">{p.banner_path ? "banner" : "add banner"}</T>
          </Pressable>
          <Pressable accessibilityLabel="Settings" onPress={() => router.push("/settings")} hitSlop={10} style={{ padding: 6 }}><Icon name="menu" size={24} color="#FFFBF2" /></Pressable>
        </Row>
      </Hero>
      <View style={{ paddingHorizontal: 16, marginTop: -52, gap: 11 }}>
        <Row style={{ alignItems: "flex-end" }}>
          <Pressable onPress={() => router.push("/settings?edit=1")}>
            <View style={{ borderRadius: 42, borderWidth: 3, borderColor: c.bg }}><Avatar name={p.full_name} path={p.avatar_path} size={74} /></View>
            <View style={{ position: "absolute", right: -1, bottom: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, borderWidth: 2.5, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View>
          </Pressable>
          <View style={{ flex: 1, paddingBottom: 2 }}>
            <Row gap={5}><T size={20} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={15} /> : null}</Row>
          </View>
          <Pressable onPress={() => router.push(`/u/${p.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft, marginBottom: 4 }}>
            <Icon name="eye" size={14} color={c.ink} /><T size={13} weight="bold">preview</T>
          </Pressable>
        </Row>
        {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pills.map((x) => <View key={x} style={{ paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 7, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="semi" asis style={{ lineHeight: 15 }}>{x}</T></View>)}</View> : null}
        <Row gap={8}>
          <SoftButton flex label="edit profile" onPress={() => router.push("/settings?edit=1")} />
          <SoftButton flex label="share profile" onPress={() => router.push(`/u/${p.id}?share=1`)} />
          <SoftButton icon="qr" onPress={() => router.push(`/u/${p.id}?share=1`)} />
          <SoftButton icon="addfriend" onPress={() => router.push("/campus?seg=people")} />
        </Row>

        <Card style={{ borderRadius: 14, marginTop: 4 }} onPress={() => router.push("/cash-out")}>
          <Row style={{ justifyContent: "space-between" }}>
            <View style={{ gap: 2, flex: 1 }}>
              <Row gap={8} style={{ alignItems: "baseline" }}>
                <T size={22} weight="display">{dollars(bal.data ?? 0)}</T>
                <T size={12} weight="bold">balance</T>
              </Row>
              {lastEarned ? <T size={12.5} weight="regular" color={c.muted2} asis lines={1}><T size={12.5} weight="bold" color={c.money}>+{dollars(lastEarned.amount_cents)}</T>  {lastEarned.note ?? lastEarned.kind?.replace("_", " ")}</T>
                : <T size={12.5} color={c.muted2}>{p.verified ? "do a task to earn" : "cashing out needs the verified check"}</T>}
            </View>
            <Icon name="chevron" color={c.muted} />
          </Row>
        </Card>

        <Row style={{ justifyContent: "space-between", marginTop: 10 }}>
          <T size={17} weight="display">{range(days[0], days[2])}</T>
          <Row gap={8}>
            <Pressable accessibilityLabel="Earlier" disabled={offset === 0} onPress={() => setOffset(Math.max(0, offset - 3))} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", opacity: offset === 0 ? 0.35 : 1 }}><Icon name="back" size={13} color={c.ink} /></Pressable>
            <Pressable accessibilityLabel="Later" disabled={offset >= 9} onPress={() => setOffset(Math.min(9, offset + 3))} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", opacity: offset >= 9 ? 0.35 : 1 }}><Icon name="chevron" size={15} color={c.ink} /></Pressable>
          </Row>
        </Row>
        <Row gap={8}><T size={12} weight="semi" color={c.muted2}>{offset === 0 ? "this week" : offset < 7 ? "coming up" : "next week"}</T><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /></Row>
        <Row gap={6} style={{ alignItems: "flex-start" }}>
          {days.map((d) => {
            const isToday = d.getTime() === today.getTime();
            const list = itemsOn(d);
            const cls = (classes.data ?? []).filter((b) => b.days.includes(d.getDay()));
            return (
              <View key={d.getTime()} style={{ flex: 1, gap: 6 }}>
                <View style={{ alignItems: "center", gap: 2 }}>
                  <T size={11} weight="semi" color={isToday ? c.roseInk : c.muted2}>{d.toLocaleDateString("en", { weekday: "short" })}</T>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: isToday ? c.pink : "transparent", alignItems: "center", justifyContent: "center" }}><T size={15} weight={isToday ? "bold" : "body"} color={isToday ? c.ink : c.muted2} style={{ lineHeight: 18 }}>{d.getDate()}</T></View>
                </View>
                {cls.map((b) => (
                  <Pressable key={b.id} onPress={() => router.push("/schedule")} style={{ borderRadius: 6, backgroundColor: c.blueTint, paddingVertical: 4, paddingHorizontal: 7, borderLeftWidth: 3, borderLeftColor: c.blueInk }}>
                    <Row gap={4}><Icon name="cap" size={10} color={c.blueInk} /><T size={10.5} weight="semi" color={c.blueInk} style={{ lineHeight: 13 }}>{minLabel(b.start_min)}</T></Row>
                    <T size={12} weight="bold" asis lines={2} style={{ lineHeight: 15 }}>{b.title}</T>
                  </Pressable>
                ))}
                {list.map((w) => {
                  const cover = publicUrl("media", w.cover);
                  return (
                    <Pressable key={w.key} onPress={() => router.push(w.kind === "task" ? `/task/${w.id}` : `/event/${w.id}`)} style={{ borderRadius: 10, overflow: "hidden", backgroundColor: w.kind === "task" ? c.butter : w.kind === "hosting" ? c.pink : c.blue, minHeight: cover ? 132 : 0 }}>
                      {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                      {cover ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.35)" }} /> : null}
                      <View style={{ padding: 8, gap: 1, flex: 1, justifyContent: "flex-end" }}>
                        <T size={10.5} weight="bold" color={cover ? "#FFFBF2" : c.muted2}>{w.kind === "task" && w.pay ? `${dollars(w.pay)} task` : w.kind === "hosting" ? "hosting" : clock(new Date(w.at))}</T>
                        <T size={13} weight="bold" asis lines={3} color={cover ? "#FFFBF2" : c.ink} style={{ lineHeight: 16 }}>{w.title}</T>
                        <T size={10.5} weight="semi" color={cover ? "#FFFBF2" : c.muted2} asis lines={1}>{w.kind === "event" ? "" : clock(new Date(w.at)) + (w.where ? " · " : "")}{w.where ?? ""}</T>
                      </View>
                    </Pressable>
                  );
                })}
                {!list.length && !cls.length ? <View style={{ height: 44, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: c.line }} /> : null}
              </View>
            );
          })}
        </Row>
        <Pressable onPress={() => router.push("/schedule")}><Row gap={6}><Icon name="cap" size={15} color={c.muted2} /><T size={13} weight="black" color={c.muted2}>{(classes.data ?? []).length ? "edit your classes" : "add your classes"}</T></Row></Pressable>

        <Pressable onPress={() => Share.share({ message: `join me on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}` }).catch(() => {})} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, marginTop: 6 }}>
          <Icon name="addfriend" size={20} color={c.ink} />
          <View style={{ flex: 1 }}><T size={15} weight="black">invite friends</T><T size={12.5} color={c.muted2}>rally is better with your people on it</T></View>
          <Icon name="share" size={17} color={c.muted2} />
        </Pressable>
        <Pressable onPress={() => router.push("/wrapped")} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.pink }}>
          <Icon name="star" size={20} color={c.pinkInk} />
          <View style={{ flex: 1 }}><T size={15} weight="black" color={c.pinkInk}>your year on rally</T><T size={12.5} color={c.pinkInk}>events, tasks and people, wrapped up</T></View>
          <Icon name="chevron" size={14} color={c.pinkInk} />
        </Pressable>
        <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>your orgs</T>
        {(orgs.data ?? []).map((m: any) => (
          <Pressable key={m.org.id} onPress={() => router.push(`/org/${m.org.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar name={m.org.name} path={m.org.logo_path} size={40} square bg={m.org.color} />
            <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{m.org.name}</T><T size={12.5} color={c.muted2}>{m.title ?? m.role}</T></View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        ))}
        {!orgs.data?.length ? <T size={14} color={c.muted2}>join orgs from campus</T> : null}
      </View>
    </ScrollView>
    </Animated.View>
    </View>
    </TabIn>
  );
}
