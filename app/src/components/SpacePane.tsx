// A space's home inside social (your class, the incoming class, where you live), laid out like an org's: a banner
// in the space's colour with its tile over the edge, its name and who's in it, then its channels as plain rows.
// Tapping a channel opens it like any org channel; tapping the name opens the full space page for everything else.
import { ChanIcon } from "./ChanIcon";
import { OrgBanner } from "./OrgBanner";
import { polished } from "@/lib/frost";
import { useQuery } from "@tanstack/react-query";
import { useSwiping } from "./gestures";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { useClassSpace, useMe, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { pastelFor, useColors, rad } from "@/lib/theme";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { Row, Sheet, SpaceAvatar, T } from "./ui";
import { MembersList } from "./MembersList";
import { swallowRelease } from "./gestures";

export type SpaceKey = "@class" | "@inc" | "@home" | "@int";
export const isSpaceKey = (k: string | null): k is SpaceKey => k === "@class" || k === "@inc" || k === "@home" || k === "@int";

type Chan = { id: string; name: string; icon: IconName; unread?: boolean; note?: string; go?: () => void };

export function SpacePane({ onFirst, space, selected, onOpen, onGuide, onHoldHeader, onHoldChannel }: { /** the chat this space opens on */ onFirst?: (id: string) => void; space: SpaceKey; selected?: string | null; onOpen: (id: string) => void; onGuide?: () => void;
  /** hold the space's name: its menu, the same as holding it on the strip */
  onHoldHeader?: () => void;
  /** hold a channel: the channel menu, the same as in an org */
  onHoldChannel?: (ch: { id: string; name: string; unread?: boolean }) => void }) {
  const c = useColors();
  const me = useMe();
  const swiping = useSwiping();   // a row under the finger stops looking pressed once the page starts sliding
  const cls = useClassSpace();
  const mates = useQuery({ queryKey: ["classmates"], queryFn: api.classmates, enabled: space === "@class" });
  const threadsId = useQuery({ queryKey: ["classThreads"], queryFn: api.myClassThreads, enabled: space === "@class" });
  const homes = useQuery({ queryKey: ["homes"], queryFn: api.homes, enabled: space === "@home" });
  const inc = useQuery({ queryKey: ["incomingSpace"], queryFn: api.incomingSpace, enabled: space === "@inc" });
  const threads = useThreads();
  const [about, setAbout] = useState(false);
  const [allAreas, setAllAreas] = useState(false);   // off campus: every neighborhood's channel, not only yours
  let otherAreas = 0;
  const [people, setPeople] = useState(false);

  let title = "", sub = "", bg = c.blue, label: string | undefined, icon: IconName | undefined, page = "/class";
  let chans: Chan[] = [];
  let empty: { text: string; action: string; go: () => void } | null = null;

  if (space === "@class") {
    const yr = mates.data?.year ?? me.data?.class_year;
    label = yr ? "'" + String(yr).slice(2) : "yr";
    title = yr ? `class of ${yr}` : "your class";
    const n = (mates.data?.people ?? []).length;
    sub = n ? `${n} member${n === 1 ? "" : "s"}` : "";
    chans = [
      ...(cls.data ? [{ id: cls.data, name: "class chat", icon: "chat" as IconName }] : []),
      ...(threadsId.data ? [{ id: threadsId.data, name: "threads", icon: "layers" as IconName, note: "one topic each" }] : []),
      { id: "board", name: "pinboard", icon: "pushpin" as IconName, go: () => router.push("/class") },
    ];
    if (!yr) empty = { text: "add your class year and your year's space opens up", action: "open settings", go: () => router.push("/settings?edit=1") };
  } else if (space === "@inc") {
    const d = inc.data;
    bg = c.coral; page = "/class?incoming=1";
    label = d ? "'" + String(d.year).slice(2) : "";
    title = d ? `class of ${d.year}` : "incoming class";
    sub = d ? `${d.admitted} admitted${d.guides ? ` · ${d.guides} guides` : ""}` : "";
    chans = (d?.channels ?? []).map((ch) => ({ id: ch.id, name: ch.name, icon: (ch.name === "roommates" ? "home" : ch.name === "majors" ? "cap" : ch.name === "ask-upperclassmen" ? "star" : "chat") as IconName, unread: ch.unread }));
    if (d && !d.guide) empty = { text: "current students help the incoming class as guides: answer questions, say hi", action: "help as a guide", go: () => onGuide?.() };
  } else if (space === "@int") {
    // your interests, each its own chat with everyone at school who's into it; the pages are a tap away below
    const ints = (threads.data ?? []).filter((t) => t.category === "interest").sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
    icon = "star"; page = "/account"; title = "interests";
    sub = ints.length ? `${ints.length} ${ints.length === 1 ? "chat" : "chats"}` : "";
    chans = ints.map((t) => ({ id: t.id, name: t.name ?? "interest", icon: "chat" as IconName, unread: t.unread }));
    if (threads.isSuccess && !ints.length) empty = { text: "add interests to your profile and you're in a chat with everyone at school who's into each one", action: "add interests", go: () => router.push("/account") };
  } else {
    const mine = homes.data?.mine ?? null;
    bg = mine ? c.blueTile : c.soft; icon = mine?.kind === "off" ? "pin" : "home"; page = "/home-space";
    title = mine ? (mine.kind === "off" ? "off campus" : mine.name) : "where you live";
    sub = mine ? `${mine.people} ${mine.people === 1 ? "member" : "members"}${mine.ra ? ` · ra ${mine.ra.full_name.split(" ")[0].toLowerCase()}` : mine.i_am_ra ? " · you're the ra" : ""}` : "";
    chans = (mine?.channels ?? []).map((ch) => ({ id: ch.id, name: ch.name, icon: (ch.ra_only ? "megaphone" : mine?.kind === "off" && ch.name === mine.area ? "home" : "chat") as IconName, unread: ch.unread, note: ch.ra_only ? "from your ra" : undefined }));
    // off campus has a channel for every neighborhood. you see your own; the rest fold away under one line unless
    // one has something new (Dec 22: the full list read as a wall of channels)
    if (mine?.kind === "off") {
      const others = new Set((mine.areas ?? []).filter((a) => a !== mine.area));
      otherAreas = chans.filter((ch) => others.has(ch.name)).length;
      if (!allAreas) chans = chans.filter((ch) => !others.has(ch.name) || ch.unread || ch.id === selected);
    }
    if (homes.isSuccess && !mine) empty = { text: "pick your hall and you're in its space with everyone who lives there", action: "pick where you live", go: () => router.push("/home-space") };
  }

  const first = (chans.find((x) => x.name === "general") ?? chans.find((x) => !(x as { go?: unknown }).go))?.id;
  useEffect(() => { if (first) onFirst?.(first); }, [first, space]);   // eslint-disable-line react-hooks/exhaustive-deps

  // the banner takes the same theme colour as the space's tile
  if (!(space === "@home" && !homes.data?.mine)) bg = pastelFor(label ?? icon ?? "space", c);
  return (
    <View>
      <Pressable accessibilityLabel={`About ${title}`} onPress={() => setAbout(true)} onLongPress={onHoldHeader ? () => { swallowRelease(); onHoldHeader(); } : undefined} delayLongPress={200}>
        {/* the banner: the space's own colour with the same soft sheen as its tile */}
        <View style={{ height: 104, marginLeft: -8, marginRight: -12, marginTop: -4, borderTopLeftRadius: rad.lg, borderTopRightRadius: rad.lg, overflow: "hidden", backgroundColor: bg }}>
          {/* the same made-for-you banner an org without one gets: its tile's colour, a few quiet shapes */}
          {space === "@home" && !homes.data?.mine ? null : <OrgBanner org={{ id: label ?? icon ?? "space", name: label ?? title }} />}
        </View>
        <View style={{ marginTop: -24, marginLeft: 12, alignSelf: "flex-start", borderRadius: rad.lg, borderWidth: 3, borderColor: c.bg, backgroundColor: c.bg }}>
          <SpaceAvatar bg={bg} label={label} icon={icon} size={44} />
        </View>
        <Row gap={5} style={{ paddingHorizontal: 8, paddingTop: 6 }}>
          <T size={18} weight="black" asis lines={1} style={{ flexShrink: 1, letterSpacing: 0.1 }}>{title}</T>
          <Icon name="chevron" size={13} color={c.muted2} stroke={2.6} />
        </Row>
      </Pressable>
      {/* who's in it: the same line an org has, and it opens the same way */}
      {sub ? (
        <Pressable accessibilityLabel={`${sub}, see who`} onPress={() => (space === "@class" && (mates.data?.people ?? []).length ? setPeople(true) : router.push(page as never))}
          style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", marginLeft: 2, marginTop: 2, paddingHorizontal: 6, height: 26, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
          <T size={12.5} color={c.muted2} asis>{sub}</T>
        </Pressable>
      ) : null}
      <Sheet open={people} onClose={() => setPeople(false)} title={title} sub={sub}>
        <MembersList members={((mates.data?.people ?? []) as any[]).map((p) => ({ user: p, role: "member" }))} isMember onGo={() => setPeople(false)} word="classmates" />
      </Sheet>
      <View style={{ height: 1, backgroundColor: c.div, marginHorizontal: 4, marginTop: 12 }} />
      {empty ? (
        <View style={{ margin: 8, marginTop: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 8 }}>
          <T size={14} color={c.muted2}>{empty.text}</T>
          <Pressable onPress={empty.go} style={({ pressed }) => ({ alignSelf: "flex-start", height: 34, paddingHorizontal: 14, borderRadius: rad.sm, justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.line } : null) })}>
            <T size={13.5} weight="bold">{empty.action}</T>
          </Pressable>
        </View>
      ) : null}
      {chans.length ? <T size={13.5} weight="bold" color={c.muted2} style={{ paddingHorizontal: 10, paddingTop: 16, paddingBottom: 4 }}>channels</T> : null}
      {chans.map((ch) => {
        const on = selected === ch.id;
        const strong = on || !!ch.unread;
        return (
          <Pressable key={ch.id} onPress={() => (ch.go ? ch.go() : onOpen(ch.id))} delayLongPress={200} onLongPress={!ch.go && onHoldChannel ? () => { swallowRelease(); onHoldChannel({ id: ch.id, name: ch.name, unread: ch.unread }); } : undefined} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: on ? c.card : pressed && !swiping ? c.press : "transparent" })}>
            <ChanIcon name={ch.icon === "chat" ? "hash" : ch.icon} on={strong} />
            <T size={16} weight={strong ? "bold" : "semi"} color={strong ? c.ink : c.muted2} asis lines={1} style={{ flex: 1 }}>{ch.name}</T>
            {ch.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /> : null}
          </Pressable>
        );
      })}
      {otherAreas ? (
        <Pressable accessibilityRole="button" onPress={() => setAllAreas(!allAreas)} style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
          <T size={13.5} weight="bold" color={c.muted2}>{allAreas ? "only my neighborhood" : `${otherAreas} other neighborhoods`}</T>
        </Pressable>
      ) : null}
      {space === "@int" && chans.length ? (
        <View style={{ paddingHorizontal: 8, paddingTop: 16, gap: 8 }}>
          <T size={13.5} weight="bold" color={c.muted2}>their pages · who's into it, where it happens, the board</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {chans.map((ch) => (
              <Pressable key={ch.id} onPress={() => router.push(`/interest/${encodeURIComponent(ch.name)}` as never)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                <T size={13} weight="bold">{ch.name}</T>
              </Pressable>
            ))}
            <Pressable onPress={() => router.push("/account")} style={{ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", ...polished(c) }}><T size={13} weight="bold" color={c.muted2}>+ add</T></Pressable>
          </View>
        </View>
      ) : null}
      <Sheet open={about} onClose={() => setAbout(false)} under={<View style={{ height: 112, backgroundColor: bg }}><LinearGradient colors={["rgba(255,255,255,0.45)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /></View>}>
        <View style={{ marginTop: 48, alignSelf: "flex-start", borderRadius: Math.round(64 * 0.28) + 3, borderWidth: 3, borderColor: c.bg, backgroundColor: c.bg }}><SpaceAvatar label={label} icon={icon} size={64} /></View>
        <View style={{ gap: 3, marginTop: -4 }}>
          <T size={24} weight="display" asis>{title}</T>
          {sub ? <T size={14} color={c.muted2} asis>{sub}</T> : null}
        </View>
        <Row gap={8}>
          {([["full page", "list", () => { setAbout(false); router.push(page as never); }],
            ["notifications", "bell", () => { setAbout(false); router.push("/settings"); }],
            ...(space === "@home" ? [["move", "home", () => { setAbout(false); router.push("/home-space"); }]] : [])] as [string, IconName, () => void][]).map(([l, ic, go]) => (
            <Pressable key={l} onPress={go} style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 6, paddingVertical: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card })}>
              <Icon name={ic} size={20} color={c.ink} /><T size={12.5} weight="bold" lines={1}>{l}</T>
            </Pressable>
          ))}
        </Row>
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}>
          {chans.map((ch, i) => (
            <Pressable key={ch.id} onPress={() => { setAbout(false); ch.go ? ch.go() : onOpen(ch.id); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
              <Icon name={ch.icon} size={18} color={c.ink} /><T size={15.5} asis style={{ flex: 1 }}>{ch.name}</T><Icon name="chevron" size={13} color={c.muted} />
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}
