import { polished } from "@/lib/frost";
import type React from "react";
// The campus categories as one loop: the same order in the title dropdown on every category page, and the same order
// a sideways swipe walks through (finger left: the next one, wrapping from the last back to the first; finger right:
// out to the campus page). Some live inside the campus tab (seg), others are their own pages (path).
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { T } from "./ui";
import * as api from "@/lib/api";
import { rad, shadow, useColors } from "@/lib/theme";

/** around town's own pages, along the bottom of its banner. Deals are one of them: they're local spots too. */
export const TOWN_TABS: ["places" | "things" | "deals" | "traditions", string][] = [["places", "places"], ["things", "things to do"], ["deals", "deals"], ["traditions", "traditions"]];

export type CampusCat = { key: string; title: string; sub: string; seg?: "events" | "places" | "orgs" | "people"; path?: string };

export function useCampusCats(placesTitle = "around town"): CampusCat[] {
  const pages = useQuery({ queryKey: ["pageCounts"], queryFn: api.pageCounts, staleTime: 10 * 60_000 });
  const p = pages.data;
  return [
    { key: "events", title: "events", sub: "what's on this week", seg: "events" },
    { key: "places", title: placesTitle, sub: "places, things to do and student deals", seg: "places" },   // deals live here now, as a tab
    { key: "orgs", title: "orgs", sub: "clubs, chapters and groups on rally", seg: "orgs" },
    ...(p && !p.services ? [] : [{ key: "services", title: "services", sub: "tutors, rides and more", path: "/services" }]),
    { key: "opportunities", title: "opportunities", sub: "campus jobs, research, internships", path: "/opportunities" },
    { key: "housing", title: "housing", sub: "places rated, landlords, sublets", path: "/housing" },   // always: rating places doesn't need a sublet
    { key: "people", title: "people", sub: "find classmates", seg: "people" },
  ];
}

/** Open a category. From a category page that is its own screen, that screen is swapped rather than stacked, so
 *  backing out always lands on the campus page. */
export function goCat(cat: CampusCat, fromPage: boolean) {
  if (cat.seg) {
    if (fromPage) router.dismissAll?.();
    router.navigate({ pathname: "/campus", params: { seg: cat.seg, t: String(Date.now()) } } as never);
  } else if (fromPage) router.replace(cat.path as never);
  else router.push(cat.path as never);
}
export const nextCat = (cats: CampusCat[], key: string) => cats[(Math.max(0, cats.findIndex((c) => c.key === key)) + 1) % cats.length];
/** Out of the categories, back to the campus page itself. */
export function exitCats() {
  router.dismissAll?.();
  router.navigate({ pathname: "/campus", params: { seg: "home", t: String(Date.now()) } } as never);
}

/** The page title as the category switcher, for the category pages that are their own screens. */
export function CatTitle({ current }: { current: string }) {
  const c = useColors();
  const cats = useCampusCats();
  const [open, setOpen] = useState(false);
  const cur = cats.find((x) => x.key === current);
  return (
    <View style={{ flex: 1, zIndex: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${cur?.title ?? current}, switch category`} onPress={() => setOpen((o) => !o)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, alignSelf: "flex-start" }}>
        <T size={22} weight="display">{cur?.title ?? current}</T>
        <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} stroke={2.6} /></View>
      </Pressable>
      {open ? <CatMenu cats={cats} current={current} onPick={(k) => { setOpen(false); if (k.key !== current) goCat(k, true); }} style={{ top: 44, left: 0 }} /> : null}
    </View>
  );
}

export function CatMenu({ cats, current, onPick, style }: { cats: CampusCat[]; current: string; onPick: (c: CampusCat) => void; style?: object }) {
  const c = useColors();
  return (
    <View style={{ position: "absolute", width: 230, paddingVertical: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, ...shadow.card, ...style }}>
      {cats.map((k) => (
        <Pressable key={k.key} accessibilityRole="button" accessibilityState={{ selected: k.key === current }} onPress={() => onPick(k)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: pressed ? c.press : "transparent" })}>
          <View style={{ flex: 1 }}><T size={15} weight="bold">{k.title}</T><T size={11.5} color={c.muted2}>{k.sub}</T></View>
          {k.key === current ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** "+ add one" in a category page's header: it opens the post menu on the right tab, the one place things get added. */
export function AddBtn({ onPress, label = "add one" }: { onPress: () => void; label?: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 13, borderRadius: rad.sm, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
      <Icon name="plus" size={14} color={c.ink} stroke={2.4} /><T size={13} weight="bold">{label}</T>
    </Pressable>
  );
}

// each category's own icons, scattered over its colour when there's no photo: so deals looks like deals, housing like
// housing, not one plain colour
const MOTIFS: Record<string, IconName[]> = {
  events: ["cal", "megaphone", "star", "people"], places: ["pin", "map", "compass", "walk"], orgs: ["people", "flag", "megaphone", "star"],
  people: ["smile", "addfriend", "chat", "heart"], opportunities: ["cap", "tool", "star", "compass"], deals: ["star", "dollar", "heart", "box"], services: ["tool", "camera", "cap", "clock"],
  housing: ["home", "pin", "box", "lock"],
};
function Motif({ k }: { k: string }) {
  const icons = MOTIFS[k] ?? MOTIFS.events;
  // the same spots every time, a few sizes and turns, faint
  const spots = [[6, 18, 34, -12], [22, 58, 26, 10], [38, 12, 40, 6], [52, 62, 30, -8], [68, 22, 36, 14], [84, 54, 28, -16], [93, 8, 24, 8], [76, 78, 22, 0], [30, 84, 22, 18], [60, 40, 20, -20]];
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {spots.map(([x, y, sz, r], i) => (
        <View key={i} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: [{ rotate: `${r}deg` }], opacity: 0.22 }}>
          <Icon name={icons[i % icons.length]} size={sz} color="#FFFDF6" stroke={1.8} />
        </View>
      ))}
    </View>
  );
}

// each category's own colour, behind its banner when there's no photo to show
const WASHES: Record<string, [string, string]> = {
  events: ["#D98C93", "#F2BCC3"], places: ["#7E9A73", "#B9CFAE"], orgs: ["#6F8E9A", "#B9CFD7"], people: ["#A88AA0", "#D9C3D3"], opportunities: ["#7C8A6A", "#D3D9B8"],
  deals: ["#C99A4E", "#EFCF9F"], services: ["#8E7A6A", "#DCC0A4"], housing: ["#6F7F5E", "#C9D6B4"],
};

// each category's own photo, behind its banner when nothing there has a picture yet: real people and places,
// not a plain colour
const CAT_PHOTOS: Record<string, string> = {
  events: "ev/choir.jpg", places: "ev/coffee.jpg", orgs: "ev/trail.jpg", people: "jump.jpg", opportunities: "ev/hack2.jpg",
  deals: "ev/bbq2.jpg", services: "ev/photog.jpg", housing: "peoples.jpg",
};
const catPhoto = (k: string) => CAT_PHOTOS[k] ? (Platform.OS === "web" ? "/demo/" : "https://rallyu.app/demo/") + CAT_PHOTOS[k] : null;

/** The top of every category page: a picture (the top thing there, or the category's own photo), the title you tap to
 *  switch category, one line about it, a few live numbers, back, and its add button. */
export function CatBanner<K extends string>({ current, sub: _sub, photo, stats, action, onBack, onPick, places, tabs, tools, toolsH = 0 }: { current: string; sub: string; photo?: string | null; stats: string[];
  action?: { label: string; icon?: IconName; onPress: () => void }; onBack: () => void; onPick?: (c: CampusCat) => void; /** the places category's title (it has the town in it) */ places?: string;
  /** the category's own pages, as tabs along the bottom of the banner, like a website's nav */ tabs?: { options: [K, string][]; value: K; onChange: (k: K) => void };
  /** a category's own search and pickers, set into the bottom of the banner (toolsH is how tall they are) */ tools?: React.ReactNode; toolsH?: number }) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const cats = useCampusCats(places);
  const [open, setOpen] = useState(false);
  const cur = cats.find((x) => x.key === current);
  const w = WASHES[current] ?? WASHES.events;
  const pic = photo;   // no stock photo fallback (Dec 11): the category colour shows until something real has a picture
  const glass = "rgba(255,253,246,0.9)";
  return (
    <View style={{ zIndex: 10 }}>
      {/* edge to edge and up under the status bar, like the top of a website */}
      <View style={{ height: insets.top + 116 + (tabs ? 40 : 0) + toolsH, overflow: "hidden", backgroundColor: w[0] }}>
        {pic ? <Image source={{ uri: pic }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
          : <><LinearGradient colors={w} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /><Motif k={current} /></>}
        <LinearGradient colors={["rgba(30,20,15,0.28)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.66)"]} locations={[0, 0.35, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, paddingTop: insets.top + 6, paddingHorizontal: 14, paddingBottom: tabs || tools ? 6 : 12, justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable accessibilityLabel="Back to campus" onPress={onBack} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: glass, opacity: pressed ? 0.8 : 1 })}>
              <Icon name="back" size={16} color={c.ink} />
            </Pressable>
            <View style={{ flex: 1 }} />
            {action ? (
              <Pressable accessibilityRole="button" onPress={action.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: glass, opacity: pressed ? 0.8 : 1 })}>
                <Icon name={action.icon ?? "plus"} size={13} color={c.ink} stroke={2.4} /><T size={13} weight="bold" color={c.ink}>{action.label}</T>
              </Pressable>
            ) : null}
          </View>
          <View style={{ gap: 4 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${cur?.title ?? current}, switch category`} onPress={() => setOpen((o) => !o)} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
              <T size={26} weight="display" color="#FFFDF6" style={{ textShadowColor: "rgba(20,14,10,0.35)", textShadowRadius: 8 }}>{cur?.title ?? current}</T>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.25)", transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color="#FFFDF6" stroke={2.8} /></View>
            </Pressable>
            {stats.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
                {stats.map((s) => <View key={s} style={{ height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.22)" }}><T size={11.5} weight="black" color="#FFFDF6">{s}</T></View>)}
              </View>
            ) : null}
          </View>
        </View>
        {tools ? <View style={{ height: toolsH, justifyContent: "center" }}>{tools}</View> : null}
        {tabs ? (
          <View style={{ height: 40, flexDirection: "row", paddingHorizontal: 8, backgroundColor: "rgba(20,14,10,0.28)" }}>
            {tabs.options.map(([k, label]) => {
              const on = k === tabs.value;
              return (
                <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => tabs.onChange(k)} style={{ paddingHorizontal: 10, justifyContent: "center" }}>
                  <T size={14} weight={on ? "black" : "bold"} color={on ? "#FFFDF6" : "rgba(255,253,246,0.72)"}>{label}</T>
                  {on ? <View style={{ position: "absolute", left: 10, right: 10, bottom: 0, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: "#FFFDF6" }} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
      {open ? <CatMenu cats={cats} current={current} style={{ top: insets.top + 80, left: 12 }} onPick={(k) => { setOpen(false); if (k.key === current) return; if (onPick) onPick(k); else goCat(k, true); }} /> : null}
    </View>
  );
}
