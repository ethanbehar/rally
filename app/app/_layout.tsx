import { useHere } from "@/components/Notes";
import { titleFor } from "@/lib/title";
import { PersonCardHost } from "@/components/PersonCard";
import { Rail } from "./(tabs)/_layout";
import { useWheelAnywhere, useWide } from "@/lib/wide";
import { GetAppBanner } from "@/components/GetAppBanner";
import { limitedMayOpen, useAccess } from "@/hooks/access";
import { queryClient } from "@/lib/queryClient";
import { takeNext } from "@/lib/nextPage";
import { thinBars } from "@/lib/thinBars";
import { AlbumUploadBar } from "@/components/AlbumUploadBar";
import * as api from "@/lib/api";
import { POSES } from "@/lib/duck";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from "@expo-google-fonts/figtree";
import { Outfit_700Bold } from "@expo-google-fonts/outfit";
import { Caveat_700Bold } from "@expo-google-fonts/caveat";
import { StripeProvider } from "@/lib/pay";
import { QueryClientProvider } from "@tanstack/react-query";
import { clearCache, persistCache, restoreCache } from "@/lib/cachePersist";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Stack, router, usePathname, useSegments } from "expo-router";
import { flush, track, trackScreen } from "@/lib/track";
import { TapMap } from "@/components/TapMap";
import { RightClickMenu } from "@/components/RightClickMenu";
import { FriendsPop } from "@/components/FriendsPop";
import { PageGuard } from "@/components/PageGuard";
import { PhotoViewer } from "@/components/PhotoViewer";
import { RulesCheck } from "@/components/RulesCheck";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { startAutoFade } from "@/lib/autoFade";
import { startPressPop } from "@/lib/pressPop";
import { ShareHost } from "@/components/ShareSheet";
import { ToastProvider } from "@/components/ui";
import { DoneOverlay } from "@/components/DoneOverlay";
import { useMe } from "@/hooks/data";
import { SessionProvider, useSession } from "@/hooks/session";
import { Offline } from "@/components/Offline";
import { syncSiteScroll } from "@/lib/siteScroll";
import { installKeyboardGuard } from "@/lib/keyboardGuard";
import { installStatusStrip } from "@/lib/statusStrip";
import { setQuotes } from "@/lib/quotes";
import { listenForTaps } from "@/lib/push";
import { useColors, useIsDark, rad, fx } from "@/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});
const qc = queryClient;
// the page you're on, so a crash can bring you back to it: by the time the crash screen shows, the address is already "/"
let lastUrl = typeof location !== "undefined" ? location.pathname + location.search : "/";
persistCache(qc);

// pages anyone can open on the website without an account
const PUBLIC = new Set(["claim", "biz", "c", "e", "o", "v", "i", "[school]", "join", "schools", "clubs", "privacy", "delete-account", "terms", "welcome", "support", "stripe", "visit", "incoming", "+not-found", "features", "for-orgs", "your-page", "for-businesses", "safety", "about", "contact", "egg"]);

const SIDE_PAGES = ["org/photos/[id]", "hunt", "egg-admin", "wrapped", "wall", "draw", "plan/[id]", "moments", "moment/[id]", "shoutouts", "traditions", "borrow", "regulars", "org-board", "admin", "alumni", "class", "deals", "drop", "friends", "g/[code]", "greek", "guide", "history", "pages", "home-space", "landlords", "list", "location-groups", "market", "money", "notifications", "opportunities", "org/albums/[id]", "org/elections/[id]", "org/apps/[id]", "apply/[id]", "org/house/[id]", "org/manage/[id]", "org/new", "org/news/[id]", "org/notes/[id]", "org/setup/[id]", "org/tools/[id]", "passport", "post/[id]", "quest-admin", "recap/[id]", "schedule", "service/[id]", "services", "settings", "study", "task/[id]", "town", "swap", "graduating", "quest/[id]", "org/dues/[id]", "organize/[id]", "bid/[id]", "interest/[name]"];
const sheetOpts = { presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } } as const;

// inside pages: refreshed or opened from a link on a computer, they have no tabs under them, so the strip of pages is
// put up on its own until you go to one
const INSIDE = new Set([...SIDE_PAGES.map((n) => n.split("/")[0]), "club-edit", "booking-edit", "club-builder", "creator-builder", "creator", "gigs", "biz-admin", "chat", "board", "map", "talent", "housing", "org", "u", "event", "calendar", "edit", "account", "community", "challenges", "challenge", "classes", "albums", "album", "cash-out", "book", "thing", "wish", "wishlist", "provider", "task-cards", "creator-review"]);
/** One page broke: say so, in its place, with somewhere to go. */
function Broke({ again }: { again: () => void }) {
  const c = useColors(), wide = useWide();
  const btn = (label: string, go: () => void, main?: boolean) => <Pressable key={label} accessibilityRole="button" onPress={go} style={{ height: 46, paddingHorizontal: 20, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: main ? c.ink : c.soft }}><Text style={{ fontSize: 15.5, fontWeight: "700", color: main ? c.bg : c.ink }}>{label}</Text></Pressable>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 10, padding: 28, paddingLeft: wide ? 104 : 28 }}>
      <Image source={POSES.facedown} style={{ width: 120, height: 120 }} contentFit="contain" />
      <Text style={{ fontSize: 22, fontWeight: "800", color: c.ink }}>this page broke</Text>
      <Text style={{ fontSize: 15, color: c.muted2, textAlign: "center", maxWidth: 320, lineHeight: 21 }}>we've been told. the rest of rally still works.</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 10 }}>{btn("try again", again, true)}{btn("go back", () => { if (Platform.OS === "web" && window.history.length > 1) window.history.back(); else router.replace("/"); })}{btn("home", () => { if (Platform.OS === "web") location.assign("/"); else router.replace("/"); })}</View>
    </View>);
}
function LoneRail({ show, broke }: { show: boolean; /** the page that had the strip just broke */ broke?: boolean }) {
  const wide = useWide(), path = usePathname(), seg = useSegments();
  const me = useMe();
  // once the tabs exist they bring their own; they're still there under any page opened from them
  const [tabs, setTabs] = useState(false);
  useEffect(() => { if (seg[0] === "(tabs)") setTabs(true); }, [seg, path]);
  if (!show || !wide || (tabs && !broke)) return null;
  return <Rail index={-1} unread={0} me={me.data} go={(n) => router.navigate((n === "index" ? "/" : `/${n}`) as never)} />;
}

function Gate() {
  const [broke, setBroke] = useState<string | null>(null);
  // website mode (see siteScroll.ts) follows what is on screen from the first render on. runs after any website
  // page underneath has registered itself, so it never switches the mode off for one that is really showing.
  useWheelAnywhere();
  useEffect(() => { syncSiteScroll(); installKeyboardGuard(); installStatusStrip(); startAutoFade(); startPressPop(); }, []);
  const { session, ready } = useSession();
  const me = useMe();
  const seg = useSegments();
  const access = useAccess(!!me.data?.onboarded);
  useHere(!!me.data?.onboarded);
  const c = useColors();
  // the last screen you saw comes back the moment the page is up, so reopening rally doesn't sit on loading cards
  // (any earlier and it disagrees with the prebuilt page, which makes the whole thing redraw)
  useEffect(() => {
    const t = setTimeout(() => {
      restoreCache(qc);
      if (typeof window !== "undefined") (window as any).__rlUp = true;   // the page's own recovery check: the app started
      // (the opening itself, #rl-boot, is lifted by <Splash /> once the feed is ready)
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // A phone's home-screen app can keep an old copy of rally open for days. When you come back to it, check
  // whether a newer version is out and, if so, reload into it (only on return, never mid-use).
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const loaded = () => { const el = Array.from(document.scripts).find((x) => x.src.indexOf("/entry-") >= 0); return el ? el.src.slice(el.src.indexOf("/entry-")) : null; };
    let hiddenAt = 0;
    const check = async () => {
      const mine = loaded();
      if (!mine) return;
      try {
        const html = await (await fetch(`/?v=${Date.now()}`, { cache: "no-store" })).text();
        const i = html.indexOf("/entry-");
        if (i < 0) return;
        const live = html.slice(i, html.indexOf(".js", i) + 3);
        if (live && live !== mine) {
          // hand the new page to the saved copy first (see public/sw.js), or the reload would land on the old one again
          const sw = typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
          if (sw) await new Promise<void>((done) => { const ch = new MessageChannel(); const t = setTimeout(done, 4000); ch.port1.onmessage = () => { clearTimeout(t); done(); }; sw.postMessage({ type: "page", path: "/", html }, [ch.port2]); });
          // the opening is still up: the reloaded page picks it up where it was (words already landed) instead of
          // playing it a second time
          try { if (document.getElementById("rl-boot")) sessionStorage.setItem("rl-upd", String(Date.now())); } catch { /* private mode */ }
          location.reload();
        }
      } catch { /* offline */ }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20_000) void check();
    };
    document.addEventListener("visibilitychange", onVis);
    // opening the app: check straight away, so a newer version swaps in while the opening goose is still up rather
    // than a few seconds into using it
    const first = setTimeout(check, 600);
    return () => { document.removeEventListener("visibilitychange", onVis); clearTimeout(first); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const top = seg[0] as string | undefined;
    if (top && PUBLIC.has(top) && !(top === "c" && session && access.limited)) return;   // before launch your creator page is yours, and the others wait
    const inAuth = top === "(auth)";
    if (!session) {
      // a shared link to an event, club or vote opens its public page instead of the sign-in wall
      const m = Platform.OS === "web" && typeof location !== "undefined" ? /^\/(event|org|vote)\/([0-9a-f-]{36})/.exec(location.pathname) : null;
      if (m) { router.replace(`/${{ event: "e", org: "o", vote: "v" }[m[1] as "event" | "org" | "vote"]}/${m[2]}` as never); return; }
      // on the website "/" is the front page for signed-out visitors; any other app page goes there
      if (Platform.OS === "web" && top === "(tabs)" && typeof location !== "undefined" && location.pathname === "/") return;
      if (!inAuth) router.replace(Platform.OS === "web" ? "/" : "/sign-in");
      return;
    }
    // someone who came in on a friend's link: credit the friend once
    if (me.data?.onboarded) AsyncStorage.getItem("rally.ref").then((code) => { if (code) { AsyncStorage.removeItem("rally.ref").catch(() => {}); api.claimReferral(code).catch(() => {}); } }).catch(() => {});
    // opened a club's invite link before signing in: back to it now
    if (me.data?.onboarded && top !== "i") AsyncStorage.getItem("rally.invite").then((code) => { if (code) { AsyncStorage.removeItem("rally.invite").catch(() => {}); router.push(`/i/${code}` as never); } }).catch(() => {});
    // scanned a golden egg before signing in: it counts now
    if (me.data?.onboarded && top !== "egg") AsyncStorage.getItem("rally.egg").then((code) => { if (code) { AsyncStorage.removeItem("rally.egg").catch(() => {}); router.push(`/egg/${code}` as never); } }).catch(() => {});
    if (me.data && !me.data.onboarded && (seg as string[])[1] !== "onboarding") router.replace("/onboarding");
    // before launch, someone who came in on a claim link has their club or creator page and nothing else: every other page is
    // the "opens in january" screen. (public pages returned above, so their claim link still opens.)
    else if (me.data?.onboarded && access.limited) {
      const url = Platform.OS === "web" && typeof location !== "undefined" ? location.pathname + location.search : (seg as string[]).join("/");
      if (!limitedMayOpen(top, (seg as string[])[1], url, access.orgs.map((o) => o.id), access.creator?.handle)) router.replace("/early" as never);
    }
    else if (me.data?.onboarded && inAuth) router.replace("/");
  }, [ready, session, me.data, seg, access.limited, access.orgs.length, access.creator?.handle]);
  // a claim link or a creator's page that sent someone to sign up: open it again now that they have an account
  useEffect(() => { if (session && me.data?.onboarded) takeNext().then((to) => { if (to) router.replace(to as never); }); }, [!!session, me.data?.onboarded]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => listenForTaps(), []);
  // the goose's lines, if an admin has written their own
  useEffect(() => { if (session) api.gooseQuotes().then(setQuotes).catch(() => {}); }, [!!session]);   // eslint-disable-line react-hooks/exhaustive-deps
  const path = usePathname();
  useEffect(() => { if (Platform.OS === "web" && typeof location !== "undefined") lastUrl = location.pathname + location.search; }, [path]);
  useEffect(() => { titleFor(path); }, [path]);
  useEffect(() => { if (session) trackScreen(path); }, [path, session]);
  const dark = useIsDark();

  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      {/* "get the app", on phones in a browser. it draws nothing until a store link is set (lib/appLinks.ts).
          not over the composer or a sign-in step, and lifted above the tab bar on the tabs */}
      {["compose", "(auth)", "onboarding", "overlay", "unlocked"].includes(seg[0] as string) ? null : <GetAppBanner raised={(seg[0] as string) === "(tabs)" && !!session} />}
      <PageGuard at={path} onError={(e) => { setBroke(path); track("error", { message: String(e?.message ?? e).slice(0, 200), stack: String(e?.stack ?? "").slice(0, 600), fatal: true, boundary: true }); void Promise.resolve(flush()).catch(() => {});
        // a new version came out while this was open and the old page's files are gone: open it again, once
        if (Platform.OS === "web" && typeof location !== "undefined" && /module|chunk|import|fetch/i.test(String(e?.message))) { try { const k = "rally.fresh", t = Number(sessionStorage.getItem(k) ?? 0); if (Date.now() - t > 60_000) { sessionStorage.setItem(k, String(Date.now())); location.reload(); } } catch { /* storage blocked */ } } }}
        broke={(_e, again) => <Broke again={() => { clearCache(); void queryClient.resetQueries(); again(); }} />}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="compose" options={sheetOpts} />
        {/* previews rise over the page you were on */}
        <Stack.Screen name="u/[id]" options={sheetOpts} />
        <Stack.Screen name="org/[id]" options={sheetOpts} />
        <Stack.Screen name="event/[id]" options={sheetOpts} />
        {/* a chat sits over the page it came from, so swiping it away shows that page underneath, not a blank */}
        <Stack.Screen name="chat/[id]" options={sheetOpts} />
        <Stack.Screen name="board/[id]" options={sheetOpts} />
        {/* side pages (the Screen component): they slide in over the page they came from and drag away to the right */}
        {SIDE_PAGES.map((n) => <Stack.Screen key={n} name={n} options={sheetOpts} />)}
        <Stack.Screen name="map" options={sheetOpts} />
        {/* editing your profile rises from the bottom, over your profile */}
        <Stack.Screen name="account" options={sheetOpts} />
        <Stack.Screen name="verify" options={{ presentation: "modal" }} />
        <Stack.Screen name="cash-out" options={{ presentation: "modal" }} />
      </Stack>
      </PageGuard>
      {session ? <TapMap /> : null}
      <LoneRail broke={broke === path} show={!!session && !!me.data?.onboarded && (broke === path || INSIDE.has(String(seg[0] ?? "")))} />
      <PhotoViewer />
      <PersonCardHost />
      <RightClickMenu />
      <FriendsPop />
      <AlbumUploadBar />
      <RulesCheck />
      <Offline />
    </>
  );
}

import { installWebAlert } from "@/lib/webAlert";
import { installWebHaptics } from "@/lib/haptics";
import { Splash } from "@/components/Splash";
installWebAlert();
installWebHaptics();

/** If a screen crashes, show a way out instead of a blank page, and tell us what broke. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const [back] = useState(() => lastUrl);
  const [again] = useState(() => { try { return Platform.OS === "web" && typeof location !== "undefined" && sessionStorage.length >= 0 && Date.now() - Number(sessionStorage.getItem("rally.crash") ?? 0) > 60_000; } catch { return false; } });
  useEffect(() => {
    track("error", { message: String(error?.message ?? error).slice(0, 200), stack: String(error?.stack ?? "").slice(0, 600), fatal: true, boundary: true });
    const sent = Promise.resolve(flush()).catch(() => {});
    // most crashes right after an update come from a saved copy of a page in its old shape: forget it and open the same
    // page fresh, once. if it breaks again within a minute it's something else, and the screen below shows
    if (again) { try { sessionStorage.setItem("rally.crash", String(Date.now())); } catch { /* storage blocked */ } clearCache(); void Promise.race([sent, new Promise((r) => setTimeout(r, 600))]).then(() => location.replace(back)); }
  }, [error]);   // eslint-disable-line react-hooks/exhaustive-deps
  // one way out, and it goes home. "try again" used to redraw the page that broke on top of nothing (the composer
  // over a blank screen), so it's gone: home is reloaded clean instead
  const home = () => { clearCache(); if (Platform.OS === "web" && typeof location !== "undefined") location.replace("/"); else { try { router.replace("/"); } catch { /* no router yet */ } void retry(); } };
  const btn = { height: 48, borderRadius: rad.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 } as const;
  if (again) return <View style={{ flex: 1, backgroundColor: fx.paper }} />;
  return (
    <View style={{ flex: 1, backgroundColor: fx.paper, alignItems: "center", justifyContent: "center", padding: 28, gap: 12 }}>
      {/* the one place the duck still gets a speech bubble: rare enough to land */}
      {/* face down, hanging in from the left edge of the screen */}
      <Image source={POSES.facedown} style={{ position: "absolute", left: 0, top: "18%", width: 130, height: 130 }} contentFit="contain" />
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4 }}>
        <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: rad.md, backgroundColor: fx.cream, borderWidth: 1.5, borderColor: fx.ink }}>
          <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 16, fontWeight: "800", color: fx.ink }}>oops.</Text>
        </View>
      </View>
      <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 15, color: fx.inkFaint, textAlign: "center", maxWidth: 320 }}>something went wrong. try again in a bit.</Text>
      <Pressable onPress={home} style={[btn, { backgroundColor: fx.ink, marginTop: 8, alignSelf: "stretch", maxWidth: 320 }]}><Text maxFontSizeMultiplier={1.3} style={{ color: fx.paper, fontSize: 16, fontWeight: "700" }}>go back</Text></Pressable>
    </View>
  );
}

thinBars();

export default function Root() {
  const [loaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Outfit_700Bold, Caveat_700Bold });
  useEffect(() => { if (loaded) SplashScreen.hideAsync().catch(() => {}); }, [loaded]);
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <StripeProvider publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""} merchantIdentifier={`merchant.${Constants.expoConfig?.ios?.bundleIdentifier ?? "rally"}`} urlScheme="rally">
        <QueryClientProvider client={qc}>
          <SessionProvider>
            <ToastProvider>
              <Gate />
              <DoneOverlay />
              <Splash />
              <ShareHost />
            </ToastProvider>
          </SessionProvider>
        </QueryClientProvider>
      </StripeProvider>
    </SafeAreaProvider>
  );
}
