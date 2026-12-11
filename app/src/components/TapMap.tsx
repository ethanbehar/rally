import { pol } from "@/lib/frost";
// The analytics view (admins, web): every button and text box on the screen you're looking at gets a small number,
// how many times it was tapped, by how many people, or what share of the people who opened the screen. A bar at the
// top picks the days, school, phone or computer, and everyone or only people new this week. Your own taps aren't
// counted while it's on. Buttons named after a person or a thing ("an item") have no number: they're never recorded.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { T } from "@/components/ui";
import * as api from "@/lib/api";
import { pauseTaps, tapLabel, trackPlace } from "@/lib/track";
import { useColors, rad } from "@/lib/theme";

const KEY = "rally.tapview";
let on = Platform.OS === "web" && typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
const subs = new Set<() => void>();
export function setTapView(v: boolean) {
  on = v; pauseTaps(v);
  try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export const useTapView = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => on, () => false);
if (on) pauseTaps(true);

type Badge = { key: string; x: number; y: number; text: string; level: 0 | 1 | 2 | 3; field: boolean };
type Metric = "taps" | "people" | "share";
const SCREEN_NAMES: Record<string, string> = { "/": "home", "/compose": "post menu", "/social": "social", "/campus": "campus", "/you": "you" };

function Chip<K extends string | null>({ k, v, set, label }: { k: K; v: K; set: (k: K) => void; label: string }) {
  const c = useColors();
  const sel = k === v;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={() => set(k)}
      style={{ height: 32, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: 1.5, borderColor: sel ? c.ink : c.edge, backgroundColor: sel ? c.ink : "transparent", justifyContent: "center" }}>
      <T size={12.5} weight="bold" color={sel ? c.bg : c.ink}>{label}</T>
    </Pressable>
  );
}

/** Is something solid drawn over this element at this point? (Clear wrappers that let taps through don't count.) */
function covered(el: HTMLElement, x: number, y: number) {
  const pts = document.elementsFromPoint(Math.max(0, Math.min(window.innerWidth - 1, x)), Math.max(0, Math.min(window.innerHeight - 1, y)));
  for (const p of pts) {
    if (p === el || el.contains(p) || p.contains(el)) return false;
    if ((p as HTMLElement).closest?.("[data-tapmap]")) continue;
    const bg = getComputedStyle(p).backgroundColor;
    const a = bg.startsWith("rgba") ? Number(bg.split(",")[3]?.replace(")", "")) : bg === "transparent" ? 0 : 1;
    if (a > 0.5) return true;
  }
  return false;
}

export function TapMap() {
  const shown = useTapView();
  return Platform.OS === "web" && shown ? <TapLayer /> : null;
}

function TapLayer() {
  const c = useColors();
  const [days, setDays] = useState<"1" | "7" | "30">("7");
  // one number by default: what share of the people who opened this screen tapped it (taps and people are in filters)
  const [metric, setMetric] = useState<Metric>("share");
  const [device, setDevice] = useState<string | null>(null);
  // "settled": repeat use by people who know the app (the default, so first-visit poking around doesn't skew it);
  // "new": exploring, i.e. someone's first 3 visits or their first tap on that button
  const [who, setWho] = useState<string | null>("settled");
  const [school, setSchool] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [low, setLow] = useState(true);   // the bar sits at the bottom (the top of a screen is where the buttons are)
  const [moving, setMoving] = useState(false);   // while scrolling the numbers step aside instead of chasing the page
  const [place, setPlace] = useState(trackPlace());
  const [badges, setBadges] = useState<Badge[]>([]);
  const schools = useQuery({ queryKey: ["adminSchools"], queryFn: api.adminSchools });
  const q = useQuery({ queryKey: ["tapCounts", days, school, place.screen, place.section, device, who],
    queryFn: () => api.analyticsTaps(Number(days), school, place.screen || "/", place.section || null, device, who),
    staleTime: 5 * 60e3, refetchOnWindowFocus: false });
  // not an admin (or signed out): the server says no, so the view turns itself off
  useEffect(() => { if (q.error) setTapView(false); }, [q.error]);
  const counts = useMemo(() => new Map((q.data?.items ?? []).map((i) => [i.kind + ":" + i.label, i])), [q.data]);
  const top = Math.max(1, ...(q.data?.items ?? []).map((i) => (metric === "taps" ? i.taps : i.people)));
  const visitors = q.data?.visitors ?? 0;

  // follow the page: which screen and tab, and where each button and text box is right now
  useEffect(() => {
    let last = "";
    const scan = () => {
      const p = trackPlace();
      setPlace((o) => (o.screen === p.screen && o.section === p.section ? o : p));
      const seen = new Set<HTMLElement>();
      const out: Badge[] = [];
      const els = document.querySelectorAll<HTMLElement>('button,a,input,textarea,[contenteditable="true"],[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[role="menuitem"],[aria-label]');
      els.forEach((el, n) => {
        if (el.closest("[data-tapmap]")) return;
        const hit = tapLabel(el);
        if (!hit || hit.el !== el || seen.has(el) || hit.label === "an item" || hit.label === "a field") return;
        seen.add(el);
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return;
        // only what's actually on top: not a page hidden under a sheet, or a row scrolled under the post bar
        // and not cut off by the box it scrolls in
        let top = r.top, bottom = r.bottom, left = r.left, right = r.right;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          const st = getComputedStyle(a);
          if (st.overflowY === "visible" && st.overflowX === "visible") continue;
          const b = a.getBoundingClientRect();
          top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); left = Math.max(left, b.left); right = Math.min(right, b.right);
        }
        if (bottom - top < 8 || right - left < 8) return;
        if (covered(el, (left + right) / 2, (top + bottom) / 2)) return;
        const it = counts.get(hit.kind + ":" + hit.label);
        const v = !it ? 0 : metric === "taps" ? it.taps : it.people;
        if (!v) return;   // nothing on what nobody used: fewer numbers, easier to read
        const text = metric === "share" ? `${visitors ? Math.round(((it?.people ?? 0) / visitors) * 100) : 0}%` : metric === "people" ? `${v} ppl` : String(v);
        const ratio = v / top;
        // whole pixels, rounded to 2, so a button that shifts half a pixel in an animation doesn't make its number jitter
        out.push({ key: hit.label + ":" + n, x: Math.round(Math.min(window.innerWidth - 8, right) / 2) * 2, y: Math.round(Math.max(4, top) / 2) * 2, text, field: hit.kind === "field", level: !v ? 0 : ratio > 0.6 ? 3 : ratio > 0.25 ? 2 : 1 });
      });
      const sig = JSON.stringify(out);
      if (sig !== last) { last = sig; setBadges(out); }
    };
    scan();
    const t = setInterval(scan, 700);
    // scrolling: hide the numbers, put them back once the page stops
    let still: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => { setMoving(true); clearTimeout(still); still = setTimeout(() => { scan(); setMoving(false); }, 220); };
    window.addEventListener("scroll", onScroll, true);
    return () => { clearInterval(t); clearTimeout(still); window.removeEventListener("scroll", onScroll, true); };
  }, [counts, metric, top, visitors]);

  const fill = (l: Badge["level"]) => [c.card, c.pink, c.pinkLight, c.alert][l];
  const ink = (l: Badge["level"]) => (l === 3 ? "#FFFFFF" : l === 0 ? c.muted2 : c.pinkInk);
  const where = `${SCREEN_NAMES[place.screen] ?? place.screen}${place.section ? ` · ${place.section}` : ""}`;
  const fixed = { position: "fixed" } as unknown as { position: "absolute" };

  return (
    <>
      {q.isLoading || moving ? null : badges.map((b) => (
        <View key={b.key} pointerEvents="none" style={{ ...fixed, left: b.x, top: b.y, transform: [{ translateX: "-85%" as unknown as number }, { translateY: -8 }], zIndex: 9998,
          minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: fill(b.level), borderWidth: 1.5, borderColor: b.level === 3 ? c.alert : c.pinkInk,
          borderStyle: b.field ? "dashed" : "solid", alignItems: "center", justifyContent: "center" }}>
          <T size={11} weight="black" color={ink(b.level)}>{b.text}</T>
        </View>
      ))}
      {/* always at the top, whatever the bar is doing: one tap turns the view off */}
      <Pressable {...({ dataSet: { tapmap: "1" } } as object)} accessibilityRole="button" accessibilityLabel="Stop the analytics view" onPress={() => setTapView(false)}
        style={({ pressed }) => ({ ...fixed, top: 10, left: "50%" as unknown as number, transform: [{ translateX: "-50%" as unknown as number }], zIndex: 10000, flexDirection: "row", alignItems: "center", gap: 8, height: 34, paddingLeft: 12, paddingRight: 6, borderRadius: 17, backgroundColor: pressed ? "#000" : c.ink, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } })}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} />
        <T size={12.5} weight="bold" color={c.bg}>analytics view</T>
        <View style={{ height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(255,253,246,0.18)", justifyContent: "center" }}><T size={12} weight="black" color={c.bg}>stop</T></View>
      </Pressable>
      <View {...({ dataSet: { tapmap: "1" } } as object)} style={{ ...fixed, left: 8, right: 8, ...(low ? { bottom: 8 } : { top: 8 }), zIndex: 9999, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.ink,
        padding: 10, gap: 8, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={13.5} weight="black" lines={1}>{where}</T>
            <T size={11.5} color={c.muted2} lines={1}>{q.isLoading ? "loading" : `${metric === "share" ? "% of" : metric === "people" ? "people of" : "taps by"} the ${visitors} ${visitors === 1 ? "person" : "people"} who opened it · ${days === "1" ? "today" : `${days} days`}${who === "settled" ? " · using it" : who === "new" ? " · exploring" : ""}`}</T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={low ? "move the bar to the top" : "move the bar to the bottom"} onPress={() => setLow(!low)} style={{ width: 32, height: 32, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.edge, alignItems: "center", justifyContent: "center" }}>
            <T size={14} weight="black">{low ? "↑" : "↓"}</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={{ height: 32, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: 1.5, borderColor: open ? c.ink : c.edge, justifyContent: "center" }}>
            <T size={12.5} weight="bold">filters</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setTapView(false)} style={{ height: 32, paddingHorizontal: 10, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}>
            <T size={12.5} weight="bold" color={c.bg}>done</T>
          </Pressable>
        </View>
        {open ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", gap: 6 }}><Chip k="share" v={metric} set={setMetric} label="% of people" /><Chip k="people" v={metric} set={setMetric} label="people" /><Chip k="taps" v={metric} set={setMetric} label="taps" /></View>
            <View style={{ flexDirection: "row", gap: 6 }}><Chip k="1" v={days} set={setDays} label="today" /><Chip k="7" v={days} set={setDays} label="7 days" /><Chip k="30" v={days} set={setDays} label="30 days" /></View>
            <View style={{ flexDirection: "row", gap: 6 }}><Chip k={null} v={device} set={setDevice} label="any device" /><Chip k="phone" v={device} set={setDevice} label="phone" /><Chip k="computer" v={device} set={setDevice} label="computer" /></View>
            <View style={{ flexDirection: "row", gap: 6 }}><Chip k="settled" v={who} set={setWho} label="using it" /><Chip k="new" v={who} set={setWho} label="exploring" /><Chip k={null} v={who} set={setWho} label="everyone" /></View>
            {(schools.data?.length ?? 0) > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <Chip k={null} v={school} set={setSchool} label="all schools" />
                {schools.data!.map((s) => <Chip key={s.id} k={s.id} v={school} set={setSchool} label={s.short_name.toLowerCase()} />)}
              </ScrollView>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );
}
