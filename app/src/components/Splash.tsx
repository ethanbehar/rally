import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Animated, Platform, AppState, Easing, Text, View } from "react-native";
import { fonts, useColors, fx } from "@/lib/theme";
import { Logo, T } from "./ui";

const WORDS = ["events", "clubs", "side tasks", "campus"];
const ROW = 40;
const AWAY_MS = 4 * 60 * 1000;   // how long away before coming back counts as opening the app again

/** The opening beat, timed like the prototype's: the goose pops in, the words under "rally" roll quickly through
 *  what it does (events, clubs, side tasks) and land on "campus", "all in one place" fades up, then the app shows. */
// the website's ordinary pages (welcome, privacy, a shared event...) open straight away, without the app's opening
const SITE = new Set(["", "e", "o", "v", "join", "schools", "clubs", "privacy", "delete-account", "terms", "welcome", "support", "stripe", "visit", "features", "for-orgs", "your-page", "safety", "about", "contact"]);
const onSitePage = () => { try { if (Platform.OS !== "web" || typeof location === "undefined") return false; const top = location.pathname.split("/")[1] || ""; if (top) return SITE.has(top); return !Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
export function Splash() {
  // decided after the first render, so the prebuilt web page and the first render in the browser match
  const [mounted, setMounted] = useState(Platform.OS !== "web");
  useEffect(() => { setMounted(true); }, []);
  if (!mounted || onSitePage()) return null;
  return <AppSplash />;
}
function AppSplash() {
  const c = useColors();
  const qc = useQueryClient();
  const [gone, setGone] = useState(false);
  const [run, setRun] = useState(0);
  const pop = useRef(new Animated.Value(0)).current;
  const name = useRef(new Animated.Value(0)).current;
  const roll = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  // on the web the first opening is the page's own (#rl-boot in +html: pure CSS, already playing before the app
  // loaded). this only decides when it lifts. coming back after a while away, the app draws it itself (below).
  const boot = useRef<HTMLElement | null>(Platform.OS === "web" && typeof document !== "undefined" && (window as any).__rlBoot ? document.getElementById("rl-boot") : null);
  const viaBoot = run === 0 && !!boot.current;
  useEffect(() => {
    const n = false;   // plain JS animation: the same on the phone and in the browser
    [pop, name, roll, tag].forEach((v) => v.setValue(0)); fade.setValue(1);
    if (viaBoot) { /* nothing to animate here */ } else Animated.timing(pop, { toValue: 1, duration: 450, easing: Easing.bezier(0.2, 1.4, 0.4, 1), useNativeDriver: n }).start();
    Animated.timing(name, { toValue: 1, duration: 350, delay: 80, easing: Easing.out(Easing.quad), useNativeDriver: n }).start();
    Animated.timing(roll, { toValue: WORDS.length - 1, duration: 750, delay: 250, easing: Easing.bezier(0.3, 0.05, 0.15, 1), useNativeDriver: n }).start();
    Animated.timing(tag, { toValue: 1, duration: 300, delay: 1000, easing: Easing.out(Easing.quad), useNativeDriver: n }).start();
    // the opening doesn't lift until the feed underneath is ready (from the saved copy or the network), so you go
    // straight from the goose to a full page: no spinner, no cards popping in. it never waits more than a few seconds
    const started = viaBoot ? Number((window as any).__rlBoot) || Date.now() : Date.now();
    let done = false;
    // only the home page is built from the feed. opened straight onto any other page (a link, a refresh), there's nothing to wait for
    const onHome = Platform.OS !== "web" || typeof location === "undefined" || location.pathname === "/";
    const ready = () => !onHome || qc.getQueriesData({ queryKey: ["feed"] }).some(([, d]) => d != null);
    const tick = setInterval(() => {
      const t = Date.now() - started;
      if (done || t < 1550 || (!ready() && t < 4000)) return;
      done = true; clearInterval(tick);
      if (viaBoot) { const el = boot.current!; el.style.opacity = "0"; el.style.pointerEvents = "none"; setTimeout(() => { el.remove(); boot.current = null; setGone(true); }, 320); return; }
      Animated.timing(fade, { toValue: 0, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: n }).start(() => setGone(true));
    }, 80);
    return () => clearInterval(tick);
  }, [run, pop, name, roll, tag, fade, qc]);   // eslint-disable-line react-hooks/exhaustive-deps
  // coming back to the app: a short hop away changes nothing. after a few minutes away the opening plays again
  // over the top while the feed, chats and map are quietly brought up to date underneath (nothing else is refetched), the way other apps do it.
  useEffect(() => {
    let leftAt = 0;
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") { if (!leftAt) leftAt = Date.now(); return; }
      const away = leftAt ? Date.now() - leftAt : 0; leftAt = 0;
      if (away > AWAY_MS) { setGone(false); setRun((r) => r + 1); for (const k of ["feed", "threads", "notifications", "friendLocations", "myWeek"]) qc.invalidateQueries({ queryKey: [k] }); }
    });
    return () => sub.remove();
  }, [qc]);
  if (gone || viaBoot) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 60, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 14, paddingBottom: 40, opacity: fade }}>
      <Animated.View style={{ opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <Logo height={116} />
      </Animated.View>
      <Animated.View style={{ opacity: name }}><T size={46} weight="display" style={{ letterSpacing: -1, lineHeight: 48 }}>rally</T></Animated.View>
      <Animated.View style={{ width: 300, height: ROW, overflow: "hidden", opacity: name }}>
        <Animated.View style={{ transform: [{ translateY: roll.interpolate({ inputRange: [0, WORDS.length - 1], outputRange: [0, -(WORDS.length - 1) * ROW] }) }] }}>
          {WORDS.map((w, i) => (
            <View key={w} style={{ height: ROW, alignItems: "center", justifyContent: "center" }}>
              <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: ROW, color: i % 2 ? fx.rose : c.money }}>{w}</Text>
            </View>
          ))}
        </Animated.View>
      </Animated.View>
      <Animated.View style={{ marginTop: -6, opacity: tag, transform: [{ translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
        <T size={15} color={c.muted}>all in one place</T>
      </Animated.View>
    </Animated.View>
  );
}
