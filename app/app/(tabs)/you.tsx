import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QR } from "@/components/QR";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, BANNERS, Card, Hero, Loading, Row, Sheet, T, TabIn, VerifiedBadge, useToast } from "@/components/ui";
import { useActiveTasks, useBalance, useClassBlocks, useLedger, useMe, useMyOrgs, useMyWeek } from "@/hooks/data";
import { clock } from "@/lib/format";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { onNavScroll, onStatusTap } from "@/lib/nav";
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
  const [pass, setPass] = useState(false);
  const pageTop = useRef<ScrollView>(null);
  useFocusEffect(useCallback(() => { onStatusTap(() => pageTop.current?.scrollTo({ y: 0, animated: true })); return () => onStatusTap(null); }, []));
  const [suggOpen, setSuggOpen] = useState(true);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const sugg = useQuery({ queryKey: ["suggestions"], queryFn: api.suggestions });
  const visibleSugg = (sugg.data ?? []).filter((u: any) => !added[u.id]).slice(0, 8);
  const qc = useQueryClient();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const orgs = useMyOrgs();
  const week = useMyWeek();
  const classes = useClassBlocks();
  const myTasks = useActiveTasks().data ?? [];
  const [page, setPage] = useState<number>(() => Math.min(2, Math.floor(((new Date().getDay() + 6) % 7) / 3)));   // which three weekdays are showing
  const [day, setDay] = useState<Date | null>(null);   // the day whose sheet is open
  const today = useMemo(() => startOfDay(new Date()), []);
  if (!me.data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const p = me.data;
  const pills = [p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p.major, p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const lastEarned = ((ledger.data ?? []) as any[]).find((l) => l.amount_cents > 0);
  const weekStart = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY);   // monday
  const itemsOn = (d: Date) => (week.data ?? []).filter((w) => startOfDay(new Date(w.at)).getTime() === d.getTime());
  const classesOn = (d: Date) => (classes.data ?? []).filter((b) => b.days.includes(d.getDay())).sort((x, y) => x.start_min - y.start_min);

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
    <ScrollView ref={pageTop} style={[{ flex: 1 }, { overscrollBehavior: "none" } as object]} showsVerticalScrollIndicator={false} onScroll={onNavScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 200 }}>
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
          <SoftButton icon="qr" onPress={() => setPass(true)} />
          <SoftButton icon="addfriend" onPress={() => setSuggOpen(!suggOpen)} />
        </Row>
        {suggOpen && visibleSugg.length ? (
          <View style={{ gap: 8 }}>
            <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>people you may know</T><Pressable hitSlop={8} onPress={() => router.push("/friends")}><T size={12.5} weight="bold" color={c.roseInk}>friends</T></Pressable></Row>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
              {visibleSugg.map((u: any) => (
                <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={{ width: 118, padding: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", gap: 6 }}>
                  <Avatar name={u.full_name} path={u.avatar_path} size={54} />
                  <T size={13} weight="bold" asis lines={1}>{u.full_name}</T>
                  <T size={11.5} color={c.muted2} asis lines={1}>{u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : "student")}</T>
                  <Pressable accessibilityLabel={`Add ${u.full_name}`} onPress={async () => { setAdded({ ...added, [u.id]: true }); try { await api.requestFriend(u.id); toast("request sent"); } catch (e) { toast(friendlyError(e)); } }} style={{ alignSelf: "stretch", height: 30, borderRadius: 10, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={12.5} weight="bold" color={c.bg}>add</T></Pressable>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <Card style={{ borderRadius: 14, marginTop: 4 }} onPress={() => router.push("/money")}>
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
          <T size={17} weight="display">{range(weekStart, new Date(weekStart.getTime() + 13 * DAY))}</T>
          <Row gap={8}>
            <Pressable accessibilityLabel="Earlier in the week" disabled={page === 0} onPress={() => setPage(page - 1)} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", opacity: page === 0 ? 0.35 : 1 }}><Icon name="back" size={13} color={c.ink} /></Pressable>
            <Pressable accessibilityLabel="Later in the week" disabled={page === 2} onPress={() => setPage(page + 1)} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", opacity: page === 2 ? 0.35 : 1 }}><Icon name="chevron" size={13} color={c.ink} /></Pressable>
          </Row>
        </Row>
        {[0, 1].map((wk) => (
          <View key={wk} style={{ gap: 8 }}>
            <Row gap={8}><T size={12} weight="semi" color={c.muted2}>{wk === 0 ? "this week" : "next week"}</T><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /></Row>
            <Row gap={6} style={{ alignItems: "flex-start" }}>
              {[0, 1, 2].map((i) => {
                const n = page * 3 + i;
                if (n > 6) return <View key={i} style={{ flex: 1 }} />;
                const d = new Date(weekStart.getTime() + (wk * 7 + n) * DAY);
                const isToday = d.getTime() === today.getTime();
                const past = d.getTime() < today.getTime();
                const cls = classesOn(d);
                const list = itemsOn(d);
                return (
                  <Pressable key={i} accessibilityLabel={`Open ${d.toDateString()}`} onPress={() => setDay(d)} style={({ pressed }) => ({ flex: 1, gap: 6, opacity: past ? 0.5 : pressed ? 0.8 : 1 })}>
                    <View style={{ alignItems: "center", gap: 2 }}>
                      <T size={11} weight="semi" color={isToday ? c.roseInk : c.muted2}>{d.toLocaleDateString("en", { weekday: "short" })}</T>
                      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: isToday ? c.pink : "transparent", alignItems: "center", justifyContent: "center" }}><T size={15} weight={isToday ? "bold" : "body"} color={isToday ? c.ink : c.muted2} style={{ lineHeight: 18 }}>{d.getDate()}</T></View>
                    </View>
                    {cls.map((b) => (
                      <View key={b.id} style={{ borderRadius: 6, backgroundColor: c.blueTint, paddingVertical: 4, paddingHorizontal: 7, borderLeftWidth: 3, borderLeftColor: c.blueInk }}>
                        <Row gap={4}><Icon name="cap" size={10} color={c.blueInk} /><T size={10.5} weight="semi" color={c.blueInk} style={{ lineHeight: 13 }}>{minLabel(b.start_min)}</T></Row>
                        <T size={12} weight="bold" asis lines={2} style={{ lineHeight: 15 }}>{b.title}</T>
                      </View>
                    ))}
                    {list.map((w) => {
                      const cover = publicUrl("media", w.cover);
                      return (
                        <View key={w.key} style={{ borderRadius: 10, overflow: "hidden", backgroundColor: w.kind === "task" ? c.butter : w.kind === "hosting" ? c.pink : c.blue, minHeight: cover ? 132 : 0 }}>
                          {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                          {cover ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.35)" }} /> : null}
                          <View style={{ padding: 8, gap: 1, flex: 1, justifyContent: "flex-end" }}>
                            <T size={10.5} weight="bold" color={cover ? "#FFFBF2" : c.muted2}>{w.kind === "task" && w.pay ? `${dollars(w.pay)} task` : w.kind === "hosting" ? "hosting" : clock(new Date(w.at))}</T>
                            <T size={13} weight="bold" asis lines={3} color={cover ? "#FFFBF2" : c.ink} style={{ lineHeight: 16 }}>{w.title}</T>
                            <T size={10.5} weight="semi" color={cover ? "#FFFBF2" : c.muted2} asis lines={1}>{w.kind === "event" ? "" : clock(new Date(w.at)) + (w.where ? " · " : "")}{w.where ?? ""}</T>
                          </View>
                        </View>
                      );
                    })}
                    {!list.length && !cls.length ? <View style={{ height: 36, borderRadius: 8, borderWidth: 1, borderStyle: "dashed", borderColor: c.line }} /> : null}
                  </Pressable>
                );
              })}
            </Row>
          </View>
        ))}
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
        {myTasks.length ? (
          <>
            <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>your tasks</T>
            {myTasks.map((t) => (
              <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{t.title}</T><T size={12} color={c.muted2}>{t.poster_id === p.id ? (t.status === "open" ? "posted · waiting for someone" : "posted · in progress") : "you're doing this"}</T></View>
                <T size={15} weight="bold" color={c.money}>{dollars(t.pay_cents)}</T>
                <Icon name="chevron" size={14} color={c.muted} />
              </Pressable>
            ))}
          </>
        ) : null}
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
      {/* one day, opened from the week: the week strip, then that day hour by hour */}
      <Sheet open={!!day} onClose={() => setDay(null)} title={day ? `${day.getTime() === today.getTime() ? "today · " : ""}${day.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}` : ""}>
        {day ? (() => {
          const mon = new Date(day.getTime() - ((day.getDay() + 6) % 7) * DAY);
          const cls = classesOn(day);
          const list = itemsOn(day);
          const rows = [
            ...cls.map((b) => ({ key: "c" + b.id, min: b.start_min, time: minLabel(b.start_min), el: (
              <Row style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, borderLeftWidth: 3, borderLeftColor: c.blueInk }}>
                <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{b.title}</T><T size={12.5} color={c.muted2} asis>{b.location ?? `${minLabel(b.start_min)} – ${minLabel(b.end_min)}`}</T></View>
                <View style={{ paddingHorizontal: 7, height: 20, borderRadius: 6, backgroundColor: c.soft, justifyContent: "center" }}><T size={11} weight="bold" color={c.muted2}>class</T></View>
              </Row>) })),
            ...list.map((w) => { const t = new Date(w.at); const cover = publicUrl("media", w.cover); return { key: w.key, min: t.getHours() * 60 + t.getMinutes(), time: clock(t), el: (
              <Pressable onPress={() => { setDay(null); router.push(w.kind === "task" ? `/task/${w.id}` : `/event/${w.id}`); }} style={{ flex: 1, minHeight: cover ? 190 : 0, borderRadius: 14, overflow: "hidden", backgroundColor: w.kind === "task" ? c.butter : c.blue }}>
                {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                {cover ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.32)" }} /> : null}
                <View style={{ flex: 1, padding: 12, justifyContent: "flex-end", gap: 2 }}>
                  <T size={18} weight="bold" asis color={cover ? "#FFFBF2" : c.ink}>{w.title}</T>
                  <T size={12.5} weight="semi" asis color={cover ? "#FFFBF2" : c.muted2}>{clock(t)}{w.where ? " · " + w.where : ""}{w.kind === "task" && w.pay ? " · " + dollars(w.pay) : ""}</T>
                </View>
              </Pressable>) }; }),
          ].sort((x, y) => x.min - y.min);
          return (
            <>
              <Row gap={0} style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.div }}>
                {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                  const d = new Date(mon.getTime() + i * DAY);
                  const on = d.getTime() === day.getTime();
                  const busy = classesOn(d).length + itemsOn(d).length > 0;
                  return (
                    <Pressable key={i} onPress={() => setDay(d)} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                      <T size={11} weight="semi" color={c.muted2}>{d.toLocaleDateString("en", { weekday: "narrow" })}</T>
                      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}><T size={16} weight={on ? "bold" : "body"} color={on ? c.bg : c.ink}>{d.getDate()}</T></View>
                      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: busy ? c.rose : "transparent" }} />
                    </Pressable>
                  );
                })}
              </Row>
              <Row style={{ justifyContent: "space-between" }}>
                <T size={13} weight="semi" color={c.muted2}>{rows.length ? `${rows.length} ${rows.length === 1 ? "thing" : "things"} on · the rest of the day is free` : "nothing on · the whole day is free"}</T>
                <Pressable onPress={() => { setDay(null); router.push("/schedule"); }} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft }}><Icon name="edit" size={13} color={c.ink} /><T size={12.5} weight="bold">edit schedule</T></Pressable>
              </Row>
              {rows.map((r) => (
                <Row key={r.key} gap={10} style={{ alignItems: "flex-start" }}>
                  <T size={13} weight="semi" color={c.muted2} style={{ width: 52, paddingTop: 12 }}>{r.time}</T>
                  {r.el}
                </Row>
              ))}
              {!rows.length ? <Pressable onPress={() => { setDay(null); router.push("/campus?seg=events"); }} style={{ padding: 18, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, alignItems: "center", gap: 2 }}><T size={14.5} weight="bold">find something to do</T><T size={12.5} color={c.muted2}>events you save show up here</T></Pressable> : null}
            </>
          );
        })() : null}
      </Sheet>
    <Sheet open={pass} onClose={() => setPass(false)} title="my pass">
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 6 }}>
          <QR value={`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}`} size={230} />
          <T size={19} weight="display" asis>{me.data?.full_name}</T>
          <T size={13} color={c.muted2} style={{ textAlign: "center" }}>friends scan this to add you · hosts scan it to check you in</T>
          <Pressable onPress={() => Share.share({ message: `${me.data?.full_name} on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}` }).catch(() => {})} style={{ alignSelf: "stretch", height: 46, borderRadius: 14, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold">share my link</T></Pressable>
        </View>
      </Sheet>
      </TabIn>
  );
}
