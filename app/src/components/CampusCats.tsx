// The campus categories as one loop: the same order in the title dropdown on every category page, and the same order
// a sideways swipe walks through (finger left: the next one, wrapping from the last back to the first; finger right:
// out to the campus page). Some live inside the campus tab (seg), others are their own pages (path).
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { T } from "./ui";
import * as api from "@/lib/api";
import { rad, shadow, useColors } from "@/lib/theme";

export type CampusCat = { key: string; title: string; sub: string; seg?: "events" | "places" | "orgs" | "people"; path?: string };

export function useCampusCats(placesTitle = "around town"): CampusCat[] {
  const pages = useQuery({ queryKey: ["pageCounts"], queryFn: api.pageCounts, staleTime: 10 * 60_000 });
  const p = pages.data;
  return [
    { key: "events", title: "events", sub: "what's on this week", seg: "events" },
    { key: "places", title: placesTitle, sub: "places, and things to do at them", seg: "places" },
    { key: "orgs", title: "orgs", sub: "clubs, chapters and groups on rally", seg: "orgs" },
    { key: "deals", title: "deals", sub: "student discounts near campus", path: "/deals" },
    ...(p && !p.services ? [] : [{ key: "services", title: "services", sub: "tutors, rides and more", path: "/services" }]),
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
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 13, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.ink, backgroundColor: pressed ? c.press : "transparent" })}>
      <Icon name="plus" size={14} color={c.ink} stroke={2.4} /><T size={13} weight="bold">{label}</T>
    </Pressable>
  );
}
