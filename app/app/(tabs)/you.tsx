import { IgChip } from "@/components/Instagram";
import { BringRallySheet } from "@/components/BringRally";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { QR } from "@/components/QR";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calendarLinked, canLinkCalendar, importBusy, linkCalendar, syncOut, unlinkCalendar } from "@/lib/calLink";
import { Animated, Image, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ActionList, Avatar, BANNERS, Card, Hero, HeroBack, Loading, Row, Sheet, T, TabIn, VerifiedBadge, Founding, useToast } from "@/components/ui";
import { DaySheet, WeekRows } from "@/components/ProfileWeek";
import { BucketCard } from "@/components/Bucket";
import { useBalance, useClassBlocks, useFriends, useLedger, useMe, useMyOrgs, useMyWeek, useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { onNavScroll, onStatusTap } from "@/lib/nav";
import { useColors } from "@/lib/theme";

const DAY = 864e5;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const range = (a: Date, b: Date) => `${a.toLocaleDateString("en", { month: "short", day: "numeric" })} – ${b.toLocaleDateString("en", a.getMonth() === b.getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}`.toLowerCase();

/** Saved events and tasks as a calendar file: downloaded on the web, shared on a phone. */
async function exportWeeks(items: api.WeekItem[]) {
  if (!items.length) return false;
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const esc = (x: string) => x.replace(/([,;\\])/g, "\\$1");
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//rally//EN", ...items.flatMap((w) => { const st = new Date(w.at); return ["BEGIN:VEVENT", `UID:${w.key}@rallyu.app`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(new Date(st.getTime() + 36e5))}`, `SUMMARY:${esc(w.title)}`, ...(w.where ? [`LOCATION:${esc(w.where)}`] : []), "END:VEVENT"]; }), "END:VCALENDAR"].join("\r\n");
  if (Platform.OS === "web") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" })); a.download = "rally.ics"; a.click();
  } else await Share.share({ message: body }).catch(() => {});
  return true;
}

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
  const qc = useQueryClient();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const orgs = useMyOrgs();
  const week = useMyWeek();
  const classes = useClassBlocks();
  const [wkOff, setWkOff] = useState(0);   // how many weeks ahead the calendar is showing
  const [exp, setExp] = useState(false);
  const [bring, setBring] = useState(false);
  const pageY = useRef(new Animated.Value(0)).current;   // pulled past the top, the banner stretches to fill the gap
  const [calOn, setCalOn] = useState(false);
  useEffect(() => { calendarLinked().then(setCalOn).catch(() => {}); }, []);
  const [prev, setPrev] = useState(false);
  const [allOrgs, setAllOrgs] = useState(false);
  const friends = useFriends();
  const groups = useShareGroups();
  const [day, setDay] = useState<Date | null>(null);   // the day whose sheet is open
  const today = useMemo(() => startOfDay(new Date()), []);
  if (!me.data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const p = me.data;
  const pills = [p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p.major, p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const lastEarned = ((ledger.data ?? []) as any[]).find((l) => l.amount_cents > 0);
  const weekStart = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY);   // monday
  const itemsOn = (d: Date) => (week.data ?? []).filter((w) => startOfDay(new Date(w.at)).getTime() === d.getTime());
  const classesOn = (d: Date) => (classes.data ?? []).filter((b) => b.days.includes(d.getDay())).sort((x, y) => x.start_min - y.start_min);
  const closeIds = new Set(((groups.data ?? []) as any[]).filter((g) => g.name === "close friends").flatMap((g) => (g.members ?? []).map((m: any) => m.user_id)));
  const allFriends = friends.data ?? [];
  const people = (closeIds.size ? allFriends.filter((f) => closeIds.has(f.id)) : allFriends).slice(0, 8);
  const seeChips = [p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const isOfficer = (m: any) => !!m.title || (m.role && m.role !== "member");
  const myOrgs = (orgs.data ?? []) as any[];
  const officerOrgs = myOrgs.filter(isOfficer);
  const orgsHidden = !!((p as any).privacy ?? {}).orgs;
  const shownOrgs = allOrgs || !officerOrgs.length ? (officerOrgs.length ? myOrgs : myOrgs.slice(0, allOrgs ? 99 : 3)) : officerOrgs;
  const restOrgs = myOrgs.filter((m) => !(officerOrgs.length ? officerOrgs : myOrgs.slice(0, 3)).includes(m));
  const wkBtn = { width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: c.grey1, alignItems: "center", justifyContent: "center" } as const;
  const outBtn = { flex: 1, height: 38, borderRadius: 10, borderWidth: 1, borderColor: c.grey1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 } as const;
  const bigCard = { padding: 16, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div } as const;

  return (
    <TabIn style={{ backgroundColor: c.bg }} prev={() => router.navigate("/campus")} prevTab next={null}>
    <HeroBack y={pageY} height={150} photo={publicUrl("media", p.banner_path) ?? BANNERS.profile} />
    <ScrollView ref={pageTop} style={{ flex: 1 }} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }}>
      <Hero height={150} stretch={pageY} fade={c.bg} photo={publicUrl("media", p.banner_path) ?? BANNERS.profile}>
        <Row style={{ justifyContent: "flex-end" }} gap={4}>
          <Pressable accessibilityLabel={p.banner_path ? "Change your banner photo" : "Add a banner photo"} hitSlop={8} onPress={async () => {
            try {
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.85 });
              if (r.canceled) return;
              await api.updateMe({ banner_path: await uploadImage("media", r.assets[0].uri, "banners") });
              await qc.invalidateQueries({ queryKey: ["me"] }); toast("banner updated");
            } catch (e) { toast(friendlyError(e)); }
          }} style={{ height: 28, minWidth: 28, paddingHorizontal: p.banner_path ? 0 : 10, borderRadius: 14, backgroundColor: p.banner_path ? "rgba(255,251,242,0.2)" : "rgba(255,251,242,0.28)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
            <Icon name="camera" size={13} color="#FFFBF2" />{p.banner_path ? null : <T size={12} weight="bold" color="#FFFBF2">add banner</T>}
          </Pressable>
          <Pressable accessibilityLabel="Settings" onPress={() => router.push("/settings")} hitSlop={10} style={{ padding: 6 }}><Icon name="menu" size={24} color="#FFFBF2" /></Pressable>
        </Row>
      </Hero>
      <View style={{ paddingHorizontal: 16, marginTop: -72, gap: 11 }}>
        {/* solid page under the banner, so nothing behind can show through on a fast scroll */}
        <View pointerEvents="none" style={{ position: "absolute", top: 72, left: 0, right: 0, bottom: 0, backgroundColor: c.bg }} />
        <Row style={{ alignItems: "flex-end" }}>
          <Pressable onPress={() => router.push("/settings?edit=1")}>
            <View style={{ borderRadius: 42, borderWidth: 3, borderColor: c.bg }}><Avatar name={p.full_name} path={p.avatar_path} size={74} /></View>
            <View style={{ position: "absolute", right: -1, bottom: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, borderWidth: 2.5, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View>
          </Pressable>
          <View style={{ flex: 1, paddingBottom: 2 }}>
            <Row gap={5}><T size={20} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={15} /> : null}{(p as any).founding ? <Founding /> : null}</Row>
          </View>
          <Pressable onPress={() => setPrev(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft, marginBottom: 4 }}>
            <Icon name="eye" size={14} color={c.ink} /><T size={13} weight="bold">preview</T>
          </Pressable>
        </Row>
        {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pills.map((x) => <View key={x} style={{ paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 7, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="semi" asis style={{ lineHeight: 15 }}>{x}</T></View>)}<IgChip handle={(p as any).instagram} height={22} /></View> : (p as any).instagram ? <View style={{ flexDirection: "row" }}><IgChip handle={(p as any).instagram} height={22} /></View> : null}
        <Row gap={8}>
          <SoftButton flex label="edit profile" onPress={() => router.push("/settings?edit=1")} />
          <SoftButton flex label="share profile" onPress={() => router.push(`/u/${p.id}?share=1`)} />
          <SoftButton icon="qr" onPress={() => setPass(true)} />
          <SoftButton icon="addfriend" onPress={() => router.push("/friends")} />
        </Row>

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

        <Row style={{ marginTop: 8 }} gap={8}>
          <T size={17} weight="display" style={{ flex: 1 }}>{range(new Date(weekStart.getTime() + wkOff * 7 * DAY), new Date(weekStart.getTime() + (wkOff * 7 + 13) * DAY))}</T>
          {wkOff ? <Pressable accessibilityLabel="Jump to today" onPress={() => setWkOff(0)} style={wkBtn}><Icon name="cal" size={14} color={c.ink} /></Pressable> : null}
          <Pressable accessibilityLabel="Previous week" disabled={wkOff === 0} onPress={() => setWkOff(wkOff - 1)} style={[wkBtn, { opacity: wkOff === 0 ? 0.35 : 1 }]}><Icon name="back" size={13} color={c.ink} /></Pressable>
          <Pressable accessibilityLabel="Next week" disabled={wkOff >= 4} onPress={() => setWkOff(wkOff + 1)} style={[wkBtn, { opacity: wkOff >= 4 ? 0.35 : 1 }]}><Icon name="chevron" size={13} color={c.ink} /></Pressable>
        </Row>
        <WeekRows weekStart={weekStart} offset={wkOff} today={today} classesOn={classesOn} itemsOn={itemsOn} onDay={setDay} />
        <Row gap={8}>
          <Pressable onPress={() => setExp(true)} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="upload" size={15} color={c.ink} /><T size={13} weight="bold">export & sync</T></Pressable>
          <Pressable onPress={() => router.push("/history")} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="clock" size={15} color={c.ink} /><T size={13} weight="bold">history</T></Pressable>
          <Pressable onPress={() => router.push("/settings")} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="gear" size={15} color={c.ink} /><T size={13} weight="bold">settings</T></Pressable>
        </Row>
        <Pressable accessibilityLabel="Bring rally to another school" onPress={() => setBring(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.pink })}>
          <Icon name="send" size={18} color={c.pinkInk} />
          <View style={{ flex: 1 }}><T size={15} weight="black" color={c.pinkInk}>bring rally to another school</T><T size={12.5} color={c.pinkInk}>friends somewhere else? your link puts them on their school's list</T></View>
          <Icon name="chevron" size={14} color={c.pinkInk} />
        </Pressable>

        <View style={[bigCard, { gap: 12, marginTop: 8 }]}>
          <Row style={{ justifyContent: "space-between" }}><T size={13} weight="black">close friends</T><Pressable hitSlop={10} onPress={() => router.push("/location-groups")}><T size={12} weight="bold" color={c.muted2}>edit</T></Pressable></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 2 }}>
            {people.map((f) => (
              <Pressable key={f.id} onPress={() => router.push(`/u/${f.id}`)} style={{ width: 62, alignItems: "center", gap: 4 }}>
                <View style={{ width: 54, height: 54, borderRadius: 27, padding: 2, borderWidth: 2, borderColor: closeIds.has(f.id) ? c.rose : c.line }}><Avatar name={f.full_name} path={f.avatar_path} size={46} /></View>
                <T size={12} weight="bold" asis lines={1}>{f.full_name.split(" ")[0]}</T>
              </Pressable>
            ))}
            <Pressable onPress={() => router.push("/friends")} style={{ width: 62, alignItems: "center", gap: 4 }}>
              <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="people" size={20} color={c.muted2} /></View>
              <T size={12} weight="bold">{people.length ? "all" : "find friends"}</T>
            </Pressable>
          </ScrollView>
        </View>

        <View style={[bigCard, { gap: 10, marginTop: 8 }]}>
          <Row style={{ justifyContent: "space-between" }}><T size={13} weight="black">how others see you</T><Pressable hitSlop={10} onPress={() => router.push("/settings?edit=1")}><T size={12} weight="bold" color={c.muted2}>edit</T></Pressable></Row>
          <T size={14} asis color={p.bio ? c.ink : c.muted2} style={{ lineHeight: 20 }}>{p.bio || "add a line about you so people know who they're meeting"}</T>
          {seeChips.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{seeChips.map((x) => <View key={x} style={{ paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 7, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="semi" asis style={{ lineHeight: 15 }}>{x}</T></View>)}</View> : null}
        </View>

        <View style={[bigCard, { marginTop: 8 }]}><BucketCard userId={p.id} own /></View>

        <View style={[bigCard, { gap: 10, marginTop: 8 }]}>
          <T size={13} weight="black">orgs</T>
          {shownOrgs.length || restOrgs.length ? (
            <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
              {shownOrgs.map((m: any, i: number) => (
                <Pressable key={m.org.id} onPress={() => router.push(`/org/${m.org.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                  <Avatar name={m.org.name} path={m.org.logo_path} size={34} square bg={m.org.color} />
                  <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{m.org.name}</T><T size={12} asis weight={isOfficer(m) ? "bold" : "body"} color={isOfficer(m) ? c.roseInk : c.muted2}>{m.title ?? m.role}</T></View>
                  <Icon name="chevron" size={13} color={c.muted} />
                </Pressable>
              ))}
              {restOrgs.length && !allOrgs ? (
                <Pressable onPress={() => setAllOrgs(true)} style={{ flexDirection: "row", alignItems: "center", minHeight: 54, paddingHorizontal: 12, borderTopWidth: shownOrgs.length ? 1 : 0, borderTopColor: c.div }}>
                  <Row gap={0}>{restOrgs.slice(0, 4).map((m: any) => <View key={m.org.id} style={{ marginRight: -8, borderRadius: 11, borderWidth: 2, borderColor: c.card, opacity: 0.6 }}><Avatar name={m.org.name} path={m.org.logo_path} size={28} square bg={m.org.color} /></View>)}</Row>
                  <Row gap={6} style={{ flex: 1, marginLeft: 20 }}><T size={14} weight="bold" color={c.muted}>+{restOrgs.length} {restOrgs.length === 1 ? "org" : "orgs"}</T>{orgsHidden ? <Icon name="eyeoff" size={14} color={c.muted} /> : null}</Row>
                  <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.muted} /></View>
                </Pressable>
              ) : null}
              {allOrgs && restOrgs.length ? <Pressable onPress={() => setAllOrgs(false)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: c.div }}><T size={12} weight="bold" color={c.muted2}>show less</T></Pressable> : null}
            </View>
          ) : <Pressable onPress={() => router.push("/campus?seg=orgs")} style={{ height: 44, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold" color={c.muted2}>find orgs to join</T></Pressable>}
        </View>
      </View>
    </ScrollView>
      <DaySheet day={day} setDay={setDay} today={today} classesOn={classesOn} itemsOn={itemsOn} />
      <BringRallySheet open={bring} onClose={() => setBring(false)} />
      <Sheet open={exp} onClose={() => setExp(false)} title="export & sync" sub="keep rally events in your other calendars">
        <ActionList items={[
          { label: "add these weeks to my calendar", icon: "cal", onPress: () => { setExp(false); exportWeeks((week.data ?? []) as api.WeekItem[]).then((ok) => toast(ok ? "calendar file ready" : "nothing saved to export yet")); } },
          ...(canLinkCalendar ? [calOn
            ? { label: "unlink my phone's calendar", icon: "cal" as const, onPress: () => { setExp(false); unlinkCalendar().then(() => { setCalOn(false); qc.invalidateQueries({ queryKey: ["classBlocks"] }); toast("calendar unlinked"); }); } }
            : { label: "link my phone's calendar", icon: "cal" as const, onPress: () => { setExp(false); linkCalendar().then(async (ok) => {
                if (!ok) { toast("rally needs permission to use your calendar"); return; }
                setCalOn(true);
                await syncOut((week.data ?? []) as api.WeekItem[]).catch(() => {});
                const n = await importBusy().catch(() => 0);
                qc.invalidateQueries({ queryKey: ["classBlocks"] });
                toast(n ? `linked · ${n} busy times added to your week` : "linked · saved events now go to your calendar");
              }); } }] : []),
          { label: "share when i'm free", icon: "share", onPress: () => { setExp(false); router.push("/schedule"); } },
          { label: "edit classes and busy times", icon: "cap", onPress: () => { setExp(false); router.push("/schedule"); } },
        ]} />
      </Sheet>
      <Sheet open={prev} onClose={() => setPrev(false)}>
        <View style={{ height: 120, borderRadius: 16, overflow: "hidden" }}>
          <Image source={publicUrl("media", p.banner_path) ? { uri: publicUrl("media", p.banner_path)! } : BANNERS.profile} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%" }} resizeMode="cover" />
          <View style={{ position: "absolute", top: 10, left: 12, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(30,20,15,0.5)", flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="eye" size={13} color="#fffdf6" /><T size={12} weight="bold" color="#fffdf6">this is what others see</T></View>
        </View>
        <Row style={{ alignItems: "flex-end", marginTop: -46 }}>
          <View style={{ borderRadius: 42, borderWidth: 3, borderColor: c.bg }}><Avatar name={p.full_name} path={p.avatar_path} size={74} /></View>
          <Row gap={5} style={{ flex: 1, paddingBottom: 4 }}><T size={20} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={15} /> : null}{(p as any).founding ? <Founding /> : null}</Row>
        </Row>
        {p.bio ? <T size={14.5} asis style={{ lineHeight: 20 }}>{p.bio}</T> : null}
        {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pills.map((x) => <View key={x} style={{ paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 7, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="semi" asis style={{ lineHeight: 15 }}>{x}</T></View>)}<IgChip handle={(p as any).instagram} height={22} /></View> : (p as any).instagram ? <View style={{ flexDirection: "row" }}><IgChip handle={(p as any).instagram} height={22} /></View> : null}
        <BucketCard userId={p.id} />
        {myOrgs.length && !orgsHidden ? (
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
            {[...officerOrgs, ...myOrgs.filter((m) => !officerOrgs.includes(m))].slice(0, 6).map((m: any, i: number) => (
              <Row key={m.org.id} gap={12} style={{ minHeight: 52, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                <Avatar name={m.org.name} path={m.org.logo_path} size={34} square bg={m.org.color} />
                <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{m.org.name}</T><T size={12} asis weight={isOfficer(m) ? "bold" : "body"} color={isOfficer(m) ? c.roseInk : c.muted2}>{m.title ?? m.role}</T></View>
              </Row>
            ))}
          </View>
        ) : orgsHidden && myOrgs.length ? <T size={12.5} color={c.muted2}>your orgs are hidden from people who aren't your friends</T> : null}
        <Row gap={8}>
          <SoftButton flex label="edit profile" onPress={() => { setPrev(false); router.push("/settings?edit=1"); }} />
          <SoftButton flex label="share profile" onPress={() => { setPrev(false); router.push(`/u/${p.id}?share=1`); }} />
        </Row>
        <Pressable onPress={() => { setPrev(false); router.push(`/u/${p.id}`); }}><T size={12.5} weight="bold" color={c.muted2} center>open the full page</T></Pressable>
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
