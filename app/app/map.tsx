import { useUnlocks } from "@/hooks/unlocks";
import { POP_PAGE, useWide } from "@/lib/wide";
import { Tag } from "@/components/Tag";
import { pol } from "@/lib/frost";
import { found as foundIn } from "@/lib/fold";
import { CloseFriendChip } from "@/components/CloseFriend";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { taskPay } from "@/lib/taskFlow";
import { LinearGradient } from "expo-linear-gradient";
import { thump } from "@/lib/haptics";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Linking, PanResponder, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { MapTaskPin } from "@/components/MiniMap";
import { MapView, Marker } from "@/components/Map";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { Avatar, Button, Row, Sheet, T, useToast, floatGap, floatCorners, useCanModerate, useFirstDuck } from "@/components/ui";
import { nearName, placed } from "@/lib/places";
import { GooseBoat } from "@/components/GooseBoat";
import { useLive, whereText } from "@/lib/live";
import { useFeed, useFriendLocations, useMe, usePins, useShareGroups, useThreads, useCloseness, useCampus, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { useRecents } from "@/lib/recents";
import { ago, firstName, agoSaid } from "@/lib/format";
import { askForLocation, currentSpot, locationLevel, stopSharing, type LocLevel } from "@/lib/location";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { clock } from "@/lib/format";
import { fonts, useColors, rad, fx } from "@/lib/theme";

const pageY = (e: any) => e.nativeEvent?.touches?.[0]?.pageY ?? e.nativeEvent?.pageY ?? 0;
const short = (d: string) => new Date(d).toLocaleTimeString("en", { hour: "numeric", minute: new Date(d).getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(/\s*([ap]m)/, "$1");

/** The friends map, as in the prototype: a dark campus map with friends, events and paid tasks on it,
 *  and a sheet at the bottom you pull up to search, see who's out, and open whatever you tapped. */

/** "40m", "2h": how long someone has been at the spot they're at. */
function stayed(l: any) {
  const since = l.arrive_at && new Date(l.arrive_at).getTime() < Date.now() ? l.arrive_at : l.here_since ?? l.updated_at;
  const m = Math.max(1, Math.round((Date.now() - new Date(since).getTime()) / 60000));
  return m < 60 ? `${m}m` : m < 60 * 24 ? `${Math.floor(m / 60)}h${m % 60 >= 10 && m < 600 ? ` ${m % 60}m` : ""}` : `${Math.floor(m / 1440)}d`;
}
// what's nearest the middle of the map grows and gains its ring over a moment instead of popping
const EASE_FOCUS = Platform.OS === "web" ? ({ transitionProperty: "transform, border-color", transitionDuration: "240ms", transitionTimingFunction: "cubic-bezier(.3,1.2,.5,1)" } as object) : null;

/** The map as its own page (from a task card, a chat): it slides in from the right over the page you were on and
 *  slides back out when you leave, the same as every other side page. */
export default function MapScreen() {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(1)).current;
  const leaving = useRef(false);
  useEffect(() => { Animated.timing(x, { toValue: 0, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: false }).start(); }, [x]);
  const close = () => {
    if (leaving.current) return; leaving.current = true;
    Animated.timing(x, { toValue: 1, duration: 240, easing: Easing.bezier(0.4, 0, 0.6, 1), useNativeDriver: false }).start(() => (router.canGoBack() ? router.back() : router.replace("/social")));
  };
  return <Animated.View style={{ flex: 1, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, width || 390] }) }] }}><MapPane onClose={close} /></Animated.View>;
}

/** The friends map. On its own it is the /map page; the social tab also keeps one behind its chats (`embedded`)
 *  and uncovers it in place when the chats card is pulled down, so nothing is reloaded and nothing jumps. */
export function MapPane({ embedded, open = true, times = true, reveal, onClose, onBackDrag, onBackEnd }: { embedded?: boolean; open?: boolean; /** show the start times under event pins. off while the map is only a strip behind the chats */ times?: boolean; reveal?: Animated.AnimatedInterpolation<number> | Animated.Value; onClose?: () => void; onBackDrag?: (p: number) => void; onBackEnd?: (close: boolean) => void }) {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  // the map belongs to the school you're looking at: its middle, how far in it opens, its areas
  const campus = useCampus();
  const school = useSchool();
  const visiting = (school.data)?.home === false;   // an admin looking at another school: the map opens there, not on them
  const CAMPUS = useMemo(() => ({ latitude: campus.lat, longitude: campus.lng }), [campus.lat, campus.lng]);
  const SPAN = campus.span;
  // as far as the map goes by default: campus (and its other areas) plus the town around it
  const AREA = useMemo(() => {
    const pts = [{ lat: campus.lat, lng: campus.lng }, ...campus.areas];
    const la = pts.map((p) => p.lat), lo = pts.map((p) => p.lng);
    return { latitude: (Math.max(...la) + Math.min(...la)) / 2, longitude: (Math.max(...lo) + Math.min(...lo)) / 2, latitudeDelta: Math.max(0.07, SPAN * 9, (Math.max(...la) - Math.min(...la)) * 1.6 + 0.04), longitudeDelta: Math.max(0.1, SPAN * 12, (Math.max(...lo) - Math.min(...lo)) * 1.6 + 0.06) };
  }, [campus, SPAN]);
  const [areaAt, setAreaAt] = useState(0);
  const { pin, task: taskIn } = useLocalSearchParams<{ pin?: string; task?: string }>();
  // the start times under event pins ease in and out with the pull
  const timesIn = useRef(new Animated.Value(times ? 1 : 0)).current;
  useEffect(() => { Animated.timing(timesIn, { toValue: times ? 1 : 0, duration: times ? 220 : 160, useNativeDriver: Platform.OS !== "web" }).start(); }, [times, timesIn]);
  const embeddedRef = useRef(!!embedded); embeddedRef.current = !!embedded;
  const dragRef = useRef<{ move?: (p: number) => void; end?: (close: boolean) => void }>({}); dragRef.current = { move: onBackDrag, end: onBackEnd };
  const winRef = useRef(390);
  const me = useMe();
  const pins = usePins();
  const locsQ = useFriendLocations();
  // the map is on from the start (events, places, tasks). friends on it come with "your people", or as soon as one of
  // yours is sharing: an empty friends map on day one only says nobody's here
  const friendsOn = useUnlocks().on("people") || !!(locsQ.data as unknown[] | undefined)?.length;
  const locs = locsQ;
  const feed = useFeed();
  const groups = useShareGroups();   // close friends lists: who can see you, private to you
  const threadsQ = useThreads();
  const places = useQuery({ queryKey: ["savedPlaces"], queryFn: api.savedPlaces });
  const map = useRef<any>(null);
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [q, setQ] = useState("");
  const rec = useRecents();
  const qcMap = useQueryClient();
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 6000); return () => clearTimeout(t); }, []);   // never wait on the map forever
  const [whoSel, setWho] = useState<any | null>(null);
  const [ev, setEv] = useState<any | null>(null);
  const [pinSel, setPinSel] = useState<string | null>(pin ?? null);
  const [taskSel, setTaskSel] = useState<string | null>(taskIn ?? null);
  const [group, setGroup] = useState<string | null>(null);
  const [groupMenu, setGroupMenu] = useState(false);
  const [listAll, setListAll] = useState(false);
  // what's drawn on the map, picked from the menu button in the search bar and remembered on this phone
  type Layer = "friends" | "events" | "tasks" | "pins";
  const [layersAll, setLayers] = useState<Record<Layer, boolean>>({ friends: true, events: true, tasks: true, pins: true });
  const layers = friendsOn ? layersAll : { ...layersAll, friends: false };
  const [layerOpen, setLayerOpen] = useState(false);
  useEffect(() => { AsyncStorage.getItem("rally.mapLayers").then((v) => v && setLayers((l) => ({ ...l, ...JSON.parse(v) }))).catch(() => {}); }, []);
  const flip = (k: Layer) => setLayers((l) => { const n = { ...l, [k]: !l[k] }; AsyncStorage.setItem("rally.mapLayers", JSON.stringify(n)).catch(() => {}); return n; });
  const [seeOpen, setSeeOpen] = useState(false);
  // "invite": pick one of your saved events to send them
  const [inviteFor, setInviteFor] = useState<any>(null);
  const saves = useQuery({ queryKey: ["myWeek"], queryFn: api.myWeek, enabled: !!inviteFor });
  // said once, the first time someone who isn't sharing opens the map; never again after it's closed
  const [hintGone, setHintGone] = useState(() => { try { return typeof localStorage !== "undefined" && localStorage.getItem("rally.mapShareHint") === "1"; } catch { return true; } });
  const dropHint = () => { setHintGone(true); try { localStorage.setItem("rally.mapShareHint", "1"); } catch { /* fine */ } };
  const friendList = useQuery({ queryKey: ["friendsPlain"], queryFn: api.friends, enabled: seeOpen, staleTime: 5 * 60_000 });
  const [plus, setPlus] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeName, setPlaceName] = useState("");
  const [atName, setAtName] = useState("");
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const [going, setGoing] = useState<Record<string, boolean>>({});

  // opening the map while you share is when your spot updates (the web app can't update it in the background), so
  // only then may it ask; not sharing, it never asks
  const sharingMode = me.data?.location_mode;
  const [locLevel, setLocLevel] = useState<LocLevel>("off");
  useEffect(() => { locationLevel().then(setLocLevel).catch(() => {}); }, [sharingMode]);
  useEffect(() => { if (!sharingMode) return; currentSpot({ quiet: sharingMode === "off" }).then(setSpot); }, [sharingMode]);
  const hidden = me.data?.location_mode === "off";
  const priv = ((me.data)?.privacy ?? {}) as Record<string, any>;
  const until = Number(priv.loc_until ?? 0);
  useEffect(() => {
    if (until && until < Date.now() && me.data?.location_mode !== "off") {
      api.updateMe({ location_mode: "off", privacy: { ...priv, loc_until: 0 } } as never).then(() => { stopSharing(); me.refetch(); toast("your sharing time ran out · you're hidden"); }).catch(() => {});
    }
  }, [until, me.data?.location_mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the sheet: four rests (tucked, peek, half, full). drag it from the handle, the search bar or the content;
  // it follows your finger and settles on whichever rest a flick was heading for ----
  // the card floats like every other popup: the same gap at the sides and underneath, at every rest
  const wide = useWide();
  const GAP = floatGap(insets.bottom), CORN = floatCorners(insets.bottom), FOOT = insets.bottom > 0 ? 10 : 0;
  const TUCK = 64, PEEK = 122 + FOOT, OPEN = Math.round((winH || 800) * 0.56), FULL = Math.round((winH || 800) - insets.top - 64 - GAP);
  const RESTS = [TUCK, PEEK, OPEN, FULL];
  const CARD = 232 + FOOT;
  const SMALL = 196 + FOOT;   // a task: a title, a line and two buttons, with nothing left over underneath   // a person's card only needs this much
  const h = useRef(new Animated.Value(PEEK)).current;
  const tuckP = useMemo(() => h.interpolate({ inputRange: [TUCK, PEEK], outputRange: [1, 0], extrapolate: "clamp" }), [h, TUCK, PEEK]);   // 1 when the card is down to just its search pill
  const at = useRef(PEEK);                       // where the sheet is resting
  const isOpen = useRef(false);
  const [tucked, setTucked] = useState(false);   // down to its slim bar
  const openAt = useRef(0);                      // how tall the open card was, so a tucked one comes back to that
  const [full, setFull] = useState(false);       // the list inside only scrolls once the sheet is all the way up
  const settle = (to: number) => { at.current = to; isOpen.current = to >= OPEN; setFull(to >= FULL); setTucked(to <= TUCK); if (to > PEEK) openAt.current = to; Animated.spring(h, { toValue: to, useNativeDriver: false, speed: 16, bounciness: 5 }).start(); };
  const snap = (open: boolean) => settle(open ? Math.max(OPEN, at.current) : PEEK);
  const drag = useRef({ y: 0, x: 0, t: 0, from: PEEK, on: false, side: false, last: 0, lastT: 0, v: 0, top: true });
  const [vdrag, setVdrag] = useState(false);   // the card is moving up or down: the sideways rows inside hold still
  const scrollTop = useRef(0);
  const pageX = (e: any) => (e.nativeEvent.touches?.[0]?.pageX ?? e.nativeEvent.pageX ?? 0) as number;
  const begin = (e: any) => { const y = pageY(e); drag.current = { y, x: pageX(e), t: Date.now(), from: at.current, on: false, side: false, last: y, lastT: Date.now(), v: 0, top: scrollTop.current <= 0 }; };
  const moveBy = (e: any, always: boolean) => {
    const d = drag.current, y = pageY(e), dy = y - d.y;
    if (d.side) return;   // this touch is sliding a row sideways: the card stays where it is
    if (!d.on) {
      const dx = pageX(e) - d.x;
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { d.side = true; return; }
      if (Math.abs(dy) < 6) return;
      // from the content: pulling down only takes over at the top of the list; pushing up only until the sheet is full
      if (!always && ((dy > 0 && !d.top) || (dy < 0 && d.from >= FULL))) return;
      d.on = true; setVdrag(true);
    }
    const now = Date.now(); if (now > d.lastT) d.v = (y - d.last) / (now - d.lastT); d.last = y; d.lastT = now;
    const raw = d.from - dy;
    h.setValue(raw > FULL ? FULL + (raw - FULL) * 0.25 : raw < TUCK ? TUCK - (TUCK - raw) * 0.25 : raw);
  };
  const endDrag = (tapToggles: boolean) => {
    const d = drag.current;
    setVdrag(false);
    if (d.side) { d.side = false; return; }
    if (!d.on) { if (tapToggles) settle(detail ? (at.current <= TUCK ? openAt.current || OPEN : TUCK) : at.current >= OPEN ? PEEK : OPEN); return; }
    d.on = false;
    const here = d.from - (d.last - d.y), aim = here - d.v * 220;   // a flick carries about a fifth of a second further
    // with something open (a person, an event, a task) there's no half-way rest: pushed down it goes straight to the slim bar
    const rests = detail ? [TUCK, openAt.current || OPEN, FULL] : RESTS;
    const to = rests.reduce((b, r) => (Math.abs(r - aim) < Math.abs(b - aim) ? r : b), rests[0]);
    // swiping an open card (a person, an event, a task) down puts the map back as it was: the card goes, and if
    // you were looking at someone off campus, back to campus
    if (detail && to === TUCK) { const far = !!awayAt; clear(); settle(PEEK); if (far) backHome(); return; }
    settle(to);
  };
  const handle = { onTouchStart: begin, onTouchMove: (e: any) => moveBy(e, true), onTouchEnd: () => endDrag(true), onTouchCancel: () => endDrag(false) };
  const grip = { onTouchStart: begin, onTouchMove: (e: any) => moveBy(e, true), onTouchEnd: () => endDrag(false), onTouchCancel: () => endDrag(false) };
  const body = { onTouchStart: begin, onTouchMove: (e: any) => moveBy(e, false), onTouchEnd: () => endDrag(false), onTouchCancel: () => endDrag(false) };
  const close = onClose ?? (() => (router.canGoBack() ? router.back() : router.replace("/social")));
  const { width: winW } = useWindowDimensions(); winRef.current = winW || 390;
  // the back button is a little slider: it rides along under your thumb while the map stays put, and letting go
  // far enough across is what closes the map
  const backX = useRef(new Animated.Value(0)).current;
  const closeRef = useRef<() => void>(() => {});
  const backPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_, g) => { const d = Math.max(0, g.dx), lim = winRef.current * 0.5; backX.setValue(d < lim ? d : lim + (d - lim) * 0.2); },
    onPanResponderRelease: (_, g) => {
      if (g.dx > winRef.current * 0.22 || g.vx > 0.6) {
        thump();
        Animated.timing(backX, { toValue: winRef.current * 0.6, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => {
          if (embeddedRef.current && dragRef.current.end) dragRef.current.end(true); else closeRef.current();
          setTimeout(() => backX.setValue(0), 450);
        });
      } else Animated.spring(backX, { toValue: 0, useNativeDriver: false, speed: 20, bounciness: 8 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(backX, { toValue: 0, useNativeDriver: false, speed: 20, bounciness: 8 }).start(); },
  }), []);   // eslint-disable-line react-hooks/exhaustive-deps
  closeRef.current = close;
  const flying = useRef(0);   // when we last moved the map ourselves, so that move is not read as you looking around
  const fly = (lat: number, lng: number, lift = 0) => { flying.current = Date.now(); map.current?.animateToRegion?.({ latitude: lat - lift, longitude: lng, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 400); };
  // a person's card is short, and the map slides so they sit above it instead of under it
  const openFriend = (l: any) => { setEv(null); setPinSel(null); setWho(l); fly(l.lat, l.lng, 0.0011); settle(CARD); };
  const openEvent = (e: any) => { setWho(null); setPinSel(null); setEv(e); if (e.lat && e.lng) fly(e.lat, e.lng); snap(true); };
  const clear = () => { setWho(null); setEv(null); setPinSel(null); setTaskSel(null); setListAll(false); };

  const live = useLive(locs.data as any[] | undefined);
  const out = (live as any[]).filter((l) => l.user_id !== me.data?.id);
  // like Life360: as you move the map, whoever is nearest the middle comes into focus
  const [nearRaw, setNear] = useState<string | null>(null);
  const openRef = useRef(open); openRef.current = open;
  // closing the map lets go of whatever was in focus or picked, so nothing is left ringed on the strip behind the chats
  const near = open ? nearRaw : null;
  const wasOpen = useRef(open);
  useEffect(() => { if (wasOpen.current && !open && embedded) { setNear(null); setWho(null); setEv(null); setPinSel(null); setTaskSel(null); } wasOpen.current = open; }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cand = useRef<{ id: string | null; since: number }>({ id: null, since: 0 });
  const stacksRef = useRef<{ key: string; lat: number; lng: number; ids: string[] }[]>([]);
  const onMoved = (r: { latitude: number; longitude: number; latitudeDelta?: number; longitudeDelta?: number }, moving?: boolean) => {
    // while your finger is still dragging only the focus follows; the zoom-dependent grouping waits until you let go
    if (r.longitudeDelta && !moving) setSpan(r.longitudeDelta);
    if (!moving) setCentre({ lat: r.latitude, lng: r.longitude });
    if (!openRef.current) return;
    if (Date.now() - flying.current < 1200) return;
    const reach = Math.max(0.0004, (r.longitudeDelta ?? 0.008) * 0.16);
    // people, events and tasks all take part: whichever is nearest the middle comes into focus
    let best: string | null = null, bd = reach;
    const consider = (key: string, lat?: number, lng?: number) => { if (!lat || !lng) return; const d = Math.hypot((lat - r.latitude) * 1.36, lng - r.longitude); if (d < bd) { bd = d; best = key; } };
    const inStack = new Set(stacksRef.current.flatMap((g) => g.ids));
    for (const g of stacksRef.current) consider(g.key, g.lat, g.lng);
    if (layers.friends) for (const l of out) if (!inStack.has("f:" + l.user_id)) consider("f:" + l.user_id, l.lat, l.lng);
    if (layers.events) for (const e of today) if (!inStack.has("e:" + e.key)) consider("e:" + e.key, e.lat, e.lng);
    if (layers.tasks) for (const t of tasks) if (!inStack.has("t:" + t.id)) consider("t:" + t.id, t.lat, t.lng);
    if (!moving) { cand.current = { id: best, since: Date.now() }; setNear(best); return; }
    // while dragging, the focus only moves to something the middle has stayed near for a beat: sweeping across a
    // crowd doesn't flick through every face, but slowing over one still picks it up before you let go
    if (cand.current.id !== best) { cand.current = { id: best, since: Date.now() }; return; }
    if (Date.now() - cand.current.since >= 320) setNear(best);
  };
  // the map stays on campus and the town around it. friends sharing from further away are counted on a chip;
  // tapping it lifts the limit and fits them in, and "back to campus" brings you home.
  const [span, setSpan] = useState(0.008);
  const [centre, setCentre] = useState<{ lat: number; lng: number } | null>(null);   // the middle of the map once you stop moving it   // how much of the map shows, side to side (degrees)
  const [away, setAway] = useState(false);
  const [awayAt, setAwayAt] = useState<{ latitude: number; longitude: number } | null>(null);   // jumped to a friend far away: the map stays around them
  // "off campus" is past the edge of campus and of every one of its areas (a spread-out school has a wider edge)
  const EDGE_KM = Math.max(2.2, SPAN * 111 * 2.5);
  const farFrom = (l: { lat: number; lng: number }) => [{ lat: campus.lat, lng: campus.lng }, ...campus.areas].every((p) => Math.hypot((l.lat - p.lat) * 111, (l.lng - p.lng) * 81.5) > EDGE_KM);
  const offCampus = out.filter(farFrom);
  // the school changed under an open map (an admin switching schools): go there
  const firstCampus = useRef(true);
  useEffect(() => {
    if (firstCampus.current) { firstCampus.current = false; return; }
    flying.current = Date.now(); setAreaAt(0); setAway(false); setAwayAt(null);
    map.current?.animateToRegion?.({ ...CAMPUS, latitudeDelta: SPAN, longitudeDelta: SPAN }, 0);
  }, [CAMPUS.latitude, CAMPUS.longitude]);   // eslint-disable-line react-hooks/exhaustive-deps
  const places2 = [{ name: "main campus", lat: campus.lat, lng: campus.lng, span: SPAN }, ...campus.areas];
  const goArea = (i: number) => { const a = places2[i]; if (!a) return; setAreaAt(i); clear(); flying.current = Date.now(); map.current?.animateToRegion?.({ latitude: a.lat, longitude: a.lng, latitudeDelta: a.span || SPAN, longitudeDelta: a.span || SPAN }, 900); };
  // jump straight to a friend who's off the map: the campus limit lifts, then the map lands on them with their card up
  const jumpTo = (l: any) => { setAwayAt({ latitude: l.lat, longitude: l.lng }); setAway(true); setEv(null); setPinSel(null); setTaskSel(null); setWho(l); flying.current = Date.now(); setTimeout(() => { map.current?.animateToRegion?.({ latitude: l.lat - 0.0011, longitude: l.lng, latitudeDelta: 0.006, longitudeDelta: 0.006 }, 0); settle(CARD); }, 80); };
  const backHome = () => { clear(); settle(TUCK); flying.current = Date.now(); setAwayAt(null); map.current?.animateToRegion?.({ ...CAMPUS, latitudeDelta: SPAN, longitudeDelta: SPAN }, 500); setAreaAt(0); setTimeout(() => setAway(false), 700); };
  const idle = !whoSel && !ev && !pinSel && !taskSel;
  const nearLoc = near?.startsWith("f:") && idle ? out.find((l) => l.user_id === near.slice(2)) ?? null : null;
  const nearEv = near?.startsWith("e:") && idle ? near.slice(2) : null;
  const nearTask = near?.startsWith("t:") && idle ? near.slice(2) : null;
  const who = whoSel ? (out.find((l) => l.user_id === whoSel.user_id) ?? whoSel) : null;   // the friend whose card is open, wherever they are this second
  // the map's groups are your group chats: any one with a friend out on the map in it (not clubs, halls or classes)
  const outIds = new Set(out.map((l: any) => l.user_id));
  const chatGroups = ((threadsQ.data ?? []) as api.ThreadRow[]).filter((t) => t.kind === "group" && !t.org_id && !t.home_id && !(t).class_year && t.name && t.members.some((m) => m.user && outIds.has(m.user.id)))
    .map((t) => ({ id: t.id, name: t.name as string, ids: new Set(t.members.map((m) => m.user?.id)) }));
  const inGroup = (l: any) => !group || !!chatGroups.find((g) => g.id === group)?.ids.has(l.user_id);
  const closeTo = useCloseness();
  const isAway = (l: any) => farFrom(l);
  // the people you're closest to come first; anyone off campus goes to the end of the row, faded
  const shown = api.byCloseness(out.filter(inGroup), (l: any) => l.user_id, closeTo).sort((a, b) => Number(isAway(a)) - Number(isAway(b)));
  const [allOut, setAllOut] = useState(false);
  const ROW_MAX = 10;
  // zoomed out, things near each other (of the same kind) merge into one bubble with a count; tapping it zooms in
  // until they come apart. what you've picked, and you, are never merged.
  // how close (in map degrees) two things can be before they share a bubble: about a pin and a half on screen
  const near2 = span > 0.009 ? span * 0.16 : 0;
  // zoomed right out (a whole town, a big city school): everything nearby shares one bubble, whatever it is
  const mixed = span > 0.02;
  function bunch<X>(xs: X[], at: (x: X) => { lat: number; lng: number }, keep: (x: X) => boolean, r = near2): X[][] {
    if (!r) return xs.map((x) => [x]);
    const out: { c: { lat: number; lng: number }; xs: X[] }[] = []; const solo: X[][] = [];
    for (const x of xs) {
      if (keep(x)) { solo.push([x]); continue; }
      const p = at(x);
      const g = out.find((o) => Math.hypot((o.c.lat - p.lat) * 1.36, o.c.lng - p.lng) < r);
      if (g) { g.xs.push(x); const n = g.xs.length; g.c = { lat: g.c.lat + (p.lat - g.c.lat) / n, lng: g.c.lng + (p.lng - g.c.lng) / n }; }
      else out.push({ c: { lat: p.lat, lng: p.lng }, xs: [x] });
    }
    return [...solo, ...out.map((o) => o.xs)];
  }
  const mid = (pts: { lat: number; lng: number }[]) => ({ latitude: pts.reduce((a2, p) => a2 + p.lat, 0) / pts.length, longitude: pts.reduce((a2, p) => a2 + p.lng, 0) / pts.length });
  const zoomInto = (pts: { lat: number; lng: number }[]) => {
    const lat = pts.reduce((a, p) => a + p.lat, 0) / pts.length, lng = pts.reduce((a, p) => a + p.lng, 0) / pts.length;
    const d = Math.max(0.003, Math.min(span / 3, Math.max(...pts.map((p) => Math.abs(p.lng - lng))) * 3));
    map.current?.animateToRegion?.({ latitude: lat, longitude: lng, latitudeDelta: d * 0.74, longitudeDelta: d }, 400);
  };
  const bubble = (n: number, inner: React.ReactNode) => (
    <View style={{ alignItems: "center", justifyContent: "center", minWidth: 50, height: 50, paddingHorizontal: 8, borderRadius: 25, backgroundColor: "rgba(255,253,246,0.96)", borderWidth: 2, borderColor: "rgba(78,68,64,0.12)", shadowColor: fx.shadowDeep, shadowOpacity: 0.32, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}>
      {inner}
      {/* the count rides with the time labels: hidden while the map is only a strip, back as you pull */}
      <Animated.View style={{ opacity: timesIn, position: "absolute", top: -5, right: -5, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: rad.sm, backgroundColor: fx.ink, borderWidth: 2, borderColor: fx.cream, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream} style={{ lineHeight: 13 }}>{n}</T></Animated.View>
    </View>
  );
  // a multi-date event puts each of its dates on the map as its own event (its own name, photo and time); opening one
  // opens that date (Dec 11)
  const soonish = (iso: string) => { const t = new Date(iso).getTime(); return t > Date.now() - 3 * 3600e3 && t < Date.now() + 36 * 3600e3; };
  const today = ((feed.data ?? []) as any[]).filter((i) => i.type === "event" && !api.eventOver(i.event)).flatMap((i) => {
    const e0 = i.event;
    if ((e0.dates?.length ?? 0) > 1) return api.sortedDates(e0).filter((d: any) => soonish(d.starts_at) && api.dateShown(d)).map((d: any) =>
      placed({ ...e0, id: e0.id, date_id: d.id, key: e0.id + ":" + d.id, title: d.title || e0.title, cover_path: d.cover_path ?? e0.cover_path, starts_at: d.starts_at, ends_at: null, location_name: d.location_name ?? e0.location_name }, d.location_name ?? e0.location_name));
    return new Date(e0.starts_at).getTime() < Date.now() + 36 * 3600e3 ? [placed({ ...e0, key: e0.id }, e0.location_name)] : [];
  });
  const evLink = (e: any) => `/event/${e.id}${e.date_id ? `?date=${e.date_id}` : ""}`;
  const tasks = ((feed.data ?? []) as any[]).filter((i) => i.type === "task").map((i) => placed(i.task, i.task.location_name, i.task.from_name));
  const selectedPin = (pins.data ?? []).find((p) => p.id === pinSel);
  const selectedTask = tasks.find((t) => t.id === taskSel);
  // opened from a task card: go to where the task is
  const flew = useRef(false);
  useEffect(() => { if (selectedTask?.lat && selectedTask?.lng && !flew.current) { flew.current = true; const t = setTimeout(() => fly(selectedTask.lat, selectedTask.lng), 600); return () => clearTimeout(t); } }, [selectedTask]);
  // opening the map, the card settles down to just its search bar (and grab line) so the map gets the screen
  useEffect(() => { const t = setTimeout(() => (taskIn ? settle(SMALL) : at.current === PEEK && settle(TUCK)), 350); return () => clearTimeout(t); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const together = who?.place_name ? shown.filter((l) => l.place_name === who.place_name && l.user_id !== who.user_id) : [];
  const hit = (s?: string | null) => foundIn(s, q);
  const found = q.trim() ? [
    ...shown.filter((l) => hit(l.user?.full_name) || hit(l.place_name)).map((l) => ({ key: "f" + l.user_id, title: l.user?.full_name ?? "friend", sub: l.heading ? "near " + l.heading : l.place_name ?? "on campus", go: () => openFriend(l) })),
    ...today.filter((e) => hit(e.title) || hit(e.location_name)).map((e) => ({ key: "e" + e.key, title: e.title, sub: `${short(e.starts_at)} · ${e.location_name ?? "on campus"}`, go: () => openEvent(e) })),
    ...tasks.filter((t) => hit(t.title)).map((t) => ({ key: "t" + t.id, title: t.title, sub: `${taskPay(t)} · paid task`, go: () => router.push(`/task/${t.id}`) })),
    ...(pins.data ?? []).filter((p) => hit(p.body) || hit(p.location_name)).map((p) => ({ key: "p" + p.id, title: p.body, sub: p.location_name ?? "pin", go: () => { clear(); setPinSel(p.id); fly(p.lat, p.lng); snap(true); } })),
  ].slice(0, 8) : [];

  const say = async (l: any, text: string, ok: string) => {
    try {
      const th = await api.startDm(l.user_id);
      await api.sendMessage(th, text);
      // the chat list and that chat are told straight away, so the message is there when you look
      qcMap.invalidateQueries({ queryKey: ["threads"] }); qcMap.invalidateQueries({ queryKey: ["messages", th] }); qcMap.invalidateQueries({ queryKey: ["thread", th] });
      toast(ok);
    } catch (e) { toast(friendlyError(e)); }
  };
  const share = async (mode: "friends" | "groups" | "off", hours: number | null) => {
    try {
      await api.updateMe({ location_mode: mode, privacy: { ...priv, loc_until: hours ? Date.now() + hours * 3600e3 : 0 } } as never);
      if (mode === "off") await stopSharing(); else await askForLocation();
      me.refetch();
      toast(mode === "off" ? "ghost · nobody sees you" : hours ? `friends can see you for ${hours === 1 ? "an hour" : hours + " hours"}` : mode === "groups" ? "only close friends and the chats you picked can see you" : "friends can see you");
    } catch (e) { toast(friendlyError(e)); }
  };
  const glass = { backgroundColor: "rgba(210,220,224,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) };
  const glossy = Platform.OS === "web";
  const detail = !q.trim() && !!(who || ev || selectedTask || pinSel);
  const round = { width: 46, height: 46, borderRadius: 23, alignItems: "center" as const, justifyContent: "center" as const, ...glass };
  const label = (text: string) => <T size={12} weight="bold" color={fx.cream} asis lines={1} style={{ marginTop: 3, textShadowColor: "rgba(0,0,0,0.55)", textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }}>{text}</T>;
  const tile = { height: 62, borderRadius: rad.lg, alignItems: "center" as const, justifyContent: "center" as const, gap: 3, backgroundColor: c.card, borderWidth: 1, borderColor: c.div };
  // anything that would sit on top of something else (two friends in one building, a friend at an event, a task next
  // door) shares one bubble at any zoom. what you picked steps out. a bubble in the middle of the map comes into focus
  // like anything else and opens into a little row of what's in it: up to three, then +N (Dec 11)
  const picked1 = (k: string, id: string) => (k === "f" && who?.user_id === id) || (k === "e" && (ev)?.key === id) || (k === "t" && taskSel === id);
  type SItem = { k: "f" | "e" | "t"; lat: number; lng: number; id: string; o: any };
  const stacks: SItem[][] = mixed ? [] : bunch<SItem>([
    ...(layers.friends ? shown : []).map((l: any) => ({ k: "f" as const, lat: l.lat, lng: l.lng, id: l.user_id as string, o: l })),
    ...(layers.events ? today : []).filter((e: any) => e.lat && e.lng).map((e: any) => ({ k: "e" as const, lat: e.lat, lng: e.lng, id: e.key as string, o: e })),
    ...(layers.tasks ? tasks : []).filter((t: any) => t.lat && t.lng).map((t: any) => ({ k: "t" as const, lat: t.lat, lng: t.lng, id: t.id as string, o: t })),
  ].filter((x) => !picked1(x.k, x.id)), (x) => x, () => false, Math.max(near2, span * 0.085)).filter((g) => g.length > 1)
    // what's in it, in the order that matters: friends, then events, then tasks
    .map((g) => [...g].sort((a, b) => "fet".indexOf(a.k) - "fet".indexOf(b.k)));
  const stackKey = (g: SItem[]) => "s:" + g.map((x) => x.k + x.id).sort()[0];
  stacksRef.current = stacks.map((g) => ({ key: stackKey(g), lat: g.reduce((a2, x) => a2 + x.lat, 0) / g.length, lng: g.reduce((a2, x) => a2 + x.lng, 0) / g.length, ids: g.map((x) => x.k + ":" + x.id) }));
  const stacked = new Set(stacks.flat().map((x) => x.k + x.id));
  const stackLine = (g: SItem[]) => {
    const fr = g.filter((x) => x.k === "f").map((x) => firstName(x.o.user?.full_name ?? "")), evs = g.filter((x) => x.k === "e"), tk = g.filter((x) => x.k === "t").length;
    return [fr.length ? (fr.length > 2 ? `${fr.slice(0, 2).join(", ")} +${fr.length - 2}` : fr.join(" & ")) : "", evs.length === 1 ? evs[0].o.title : evs.length ? `${evs.length} events` : "", tk ? `${tk} task${tk === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
  };

  return (
    <View style={{ flex: 1, backgroundColor: fx.slate }}>
      <View pointerEvents={open ? "auto" : "none"} style={{ flex: 1 }}>
      <MapView ref={map} style={{ flex: 1 }} mapPadding={{ top: 0, right: 0, bottom: embedded && !open ? 0 : 124 + insets.bottom, left: 0 }} showsUserLocation minZoomLevel={awayAt ? 15 : away ? 3 : 12} {...({ dark: true, onMapReady: () => setReady(true), keepTo: awayAt ? { ...awayAt, latitudeDelta: 0.006, longitudeDelta: 0.008 } : away ? null : AREA } as object)} onRegionChangeComplete={(r: any) => onMoved(r)} onRegionChange={(r: any) => onMoved(r, true)} initialRegion={{ latitude: (visiting ? null : spot?.lat) ?? CAMPUS.latitude, longitude: (visiting ? null : spot?.lng) ?? CAMPUS.longitude, latitudeDelta: SPAN, longitudeDelta: SPAN }}>
        {bunch((layers.friends ? shown : []).filter((l) => (!mixed || who?.user_id === l.user_id) && !stacked.has("f" + l.user_id)), (l) => l, (l) => who?.user_id === l.user_id).map((grp) => {
          if (grp.length > 1) return (
            <Marker key={"fg" + grp[0].user_id} coordinate={mid(grp)} zIndex={2} onPress={() => zoomInto(grp)}>
              {bubble(grp.length, <View style={{ flexDirection: "row" }}>{grp.slice(0, 2).map((l, i) => <View key={l.user_id} style={{ marginLeft: i ? -12 : 0, borderRadius: rad.lg, borderWidth: 2, borderColor: fx.cream }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user_id} size={30} /></View>)}</View>)}
            </Marker>
          );
          const l = grp[0];
          const focus = who?.user_id === l.user_id || nearLoc?.user_id === l.user_id;
          return (
            <Marker key={l.user_id} coordinate={{ latitude: l.lat, longitude: l.lng }} onPress={() => openFriend(l)} zIndex={focus ? 50 : 1}>
              <View style={{ alignItems: "center" }}>
                <View style={[{ borderRadius: 28, borderWidth: 2.5, borderColor: focus ? fx.cream : "transparent", shadowColor: fx.shadowDeep, shadowOpacity: 0.32, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, transform: [{ scale: focus ? 1.16 : 1 }] }, Platform.OS === "web" ? ({ transitionProperty: "transform, border-color", transitionDuration: "240ms", transitionTimingFunction: "cubic-bezier(.3,1.2,.5,1)" } as object) : null]}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={44} /></View>
                {open ? label(firstName(l.user?.full_name)) : null}
                {open && focus ? (
                  <View style={[{ marginTop: 3, paddingHorizontal: 9, height: 20, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(243,236,224,0.94)" }, Platform.OS === "web" ? ({ animationName: "rl-fadein", animationDuration: "220ms" } as object) : null]}>
                    <Row gap={4}>{l.heading ? <Icon name="walk" size={11} color={fx.ink} stroke={2.4} /> : null}<T size={11} weight="bold" color={fx.ink} asis>{whereText(l)}{l.heading ? "" : ` · ${stayed(l)}`}</T></Row>
                  </View>
                ) : null}
              </View>
            </Marker>
          );
        })}
        {/* you, where your phone says you are: your own photo in a blue ring, so you can tell yourself from your friends */}
        {spot ? (
          <Marker key="me" coordinate={{ latitude: spot.lat, longitude: spot.lng }} onPress={() => fly(spot.lat, spot.lng)}>
            <View style={{ alignItems: "center" }}>
              <View style={{ borderRadius: 30, borderWidth: 1.5, borderColor: "rgba(127,211,230,0.9)", padding: 3, backgroundColor: "rgba(127,211,230,0.22)", shadowColor: fx.shadowDeep, shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><Avatar name={me.data?.full_name ?? "you"} path={me.data?.avatar_path} id={me.data?.id} size={40} /></View>
              <View style={{ marginTop: -7, paddingHorizontal: 7, height: 17, borderRadius: 9, justifyContent: "center", backgroundColor: "#7fd3e6" }}><T size={10} weight="black" color="#1f3a44">you</T></View>
              {open ? <View style={{ marginTop: 3, paddingHorizontal: 8, height: 18, borderRadius: 9, justifyContent: "center", backgroundColor: "rgba(31,58,68,0.72)" }}><T size={10.5} weight="bold" color="#e7f7fb" asis>{whereText({ heading: null, place_name: nearName(spot.lat, spot.lng), lat: spot.lat, lng: spot.lng })}</T></View> : null}
            </View>
          </Marker>
        ) : null}
        {bunch((layers.events ? today : []).filter((e) => e.lat && e.lng && (!mixed || (ev)?.key === e.key) && !stacked.has("e" + e.key)), (e) => e, (e) => (ev)?.key === e.key).map((grp) => grp.length > 1 ? (
          <Marker key={"eg" + grp[0].id} coordinate={mid(grp)} zIndex={3} onPress={() => zoomInto(grp)}>
            {bubble(grp.length, <Icon name="cal" size={20} color={fx.ink} />)}
          </Marker>
        ) : grp.map((e) => (
          <Marker key={"e" + e.key} coordinate={{ latitude: e.lat, longitude: e.lng }} onPress={() => openEvent(e)} zIndex={(ev)?.key === e.key ? 60 : nearEv === e.key ? 50 : 4}>
            <View style={[{ alignItems: "center", transform: [{ scale: nearEv === e.key ? 1.12 : 1 }] }, EASE_FOCUS]}>
              <View style={[{ borderRadius: 14.5, borderWidth: 2.5, borderColor: nearEv === e.key ? fx.cream : "transparent", shadowColor: fx.shadowDeep, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }, EASE_FOCUS]}><View style={{ width: 50, height: 50, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.pink }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View></View>
              <Animated.View style={{ marginTop: -9, paddingHorizontal: 7, height: 18, borderRadius: 9, justifyContent: "center", backgroundColor: "rgba(60,50,46,0.85)", opacity: timesIn, transform: [{ scale: timesIn.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}><T size={10.5} weight="bold" color={fx.cream}>{short(e.starts_at)}</T></Animated.View>
            </View>
          </Marker>
        )))}
        {/* tasks in the same building share one pin with a count; tapping it again steps through them. tasks sit
            above friends, and the one you picked above everything */}
        {(() => {
          const groups: (typeof tasks)[] = [];
          for (const t of (layers.tasks ? tasks : []).filter((t) => t.lat && t.lng && (!mixed || t.id === taskSel) && !stacked.has("t" + t.id))) {
            const g = groups.find((x) => Math.abs(x[0].lat - t.lat) < 0.00025 && Math.abs(x[0].lng - t.lng) < 0.00035);
            if (g) g.push(t); else groups.push([t]);
          }
          return bunch(groups, (g) => g[0], (g) => g.some((t) => t.id === taskSel)).map((gs) => {
            if (gs.length > 1) { const all = gs.flat(); return (
              <Marker key={"tg" + all[0].id} coordinate={mid(all)} zIndex={5} onPress={() => zoomInto(all)}>
                {bubble(all.length, <T size={20} weight="black" color={fx.denim} style={{ fontFamily: fonts.displayBold } as object}>$</T>)}
              </Marker>
            ); }
            const g = gs[0];
            const selIdx = g.findIndex((t) => t.id === taskSel);
            const t = g[Math.max(0, selIdx)];
            return (
              <Marker key={"t" + g[0].id} coordinate={{ latitude: g[0].lat, longitude: g[0].lng }} zIndex={selIdx >= 0 ? 60 : g.some((x) => x.id === nearTask) ? 50 : 5}
                onPress={() => { const next = g[(selIdx + 1) % g.length]; clear(); setTaskSel(next.id); fly(next.lat, next.lng); settle(SMALL); }}>
                <MapTaskPin price={taskPay(t)} on={selIdx >= 0 || g.some((x) => x.id === nearTask)} count={g.length} />
              </Marker>
            );
          });
        })()}
        {/* zoomed right out: one bubble per area for everything in it, with what kinds are inside */}
        {stacks.map((g) => {
          const key = stackKey(g), on = near === key && idle, at = mid(g);
          const fr = g.filter((x) => x.k === "f"), evN = g.filter((x) => x.k === "e").length, tkN = g.filter((x) => x.k === "t").length;
          if (!on) return (
            <Marker key={key} coordinate={at} zIndex={6} onPress={() => zoomInto(g)}>
              {bubble(g.length, (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {fr.length ? <View style={{ flexDirection: "row" }}>{fr.slice(0, 2).map((x, i) => <View key={x.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 999, borderWidth: 2, borderColor: fx.cream }}><Avatar name={x.o.user?.full_name ?? "?"} path={x.o.user?.avatar_path} id={x.id} size={30} /></View>)}</View> : null}
                  {evN ? <Icon name="cal" size={15} color={fx.ink} /> : null}
                  {tkN ? <T size={15} weight="black" color={fx.denim} style={{ fontFamily: fonts.displayBold } as object}>$</T> : null}
                </View>
              ))}
            </Marker>
          );
          // in focus: a row of what's here (three at most, then +N) with a line saying what it is; tap one to open it
          const shownItems = g.slice(0, 3);
          return (
            <Marker key={key} coordinate={at} zIndex={55}>
              <View style={[{ alignItems: "center", gap: 4 }, Platform.OS === "web" ? ({ animationName: "rl-fadein", animationDuration: "180ms" } as object) : null]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 5, borderRadius: 999, backgroundColor: "rgba(255,253,246,0.97)", borderWidth: 2.5, borderColor: fx.cream, shadowColor: fx.shadowDeep, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
                  {shownItems.map((x) => (
                    <Pressable key={x.k + x.id} accessibilityLabel={x.k === "f" ? x.o.user?.full_name : x.o.title} onPress={() => (x.k === "f" ? openFriend(x.o) : x.k === "e" ? openEvent(x.o) : (clear(), setTaskSel(x.id), fly(x.lat, x.lng), settle(SMALL)))}>
                      {x.k === "f" ? <Avatar name={x.o.user?.full_name ?? "?"} path={x.o.user?.avatar_path} id={x.id} size={40} />
                        : x.k === "e" ? <View style={{ width: 40, height: 40, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.pink }}>{x.o.cover_path ? <Image source={{ uri: publicUrl("media", x.o.cover_path)! }} style={{ width: 40, height: 40 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={18} color={c.ink} /></View>}</View>
                        : <MapTaskPin price={taskPay(x.o)} size={40} />}
                    </Pressable>
                  ))}
                  {g.length > 3 ? <Pressable accessibilityLabel={`${g.length - 3} more`} onPress={() => zoomInto(g)} style={{ minWidth: 40, height: 40, paddingHorizontal: 8, borderRadius: 20, backgroundColor: fx.ink, alignItems: "center", justifyContent: "center" }}><T size={14} weight="black" color={fx.cream}>+{g.length - 3}</T></Pressable> : null}
                </View>
                <View style={{ maxWidth: 240, paddingHorizontal: 9, height: 20, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(243,236,224,0.94)" }}><T size={11} weight="bold" color={fx.ink} asis lines={1}>{stackLine(g)}</T></View>
              </View>
            </Marker>
          );
        })}
        {mixed ? bunch([
          ...(layers.friends ? shown : []).filter((l) => who?.user_id !== l.user_id).map((l) => ({ k: "f" as const, lat: l.lat, lng: l.lng, id: l.user_id, f: l })),
          ...(layers.events ? today : []).filter((e) => e.lat && e.lng && (ev)?.key !== e.key).map((e) => ({ k: "e" as const, lat: e.lat, lng: e.lng, id: e.key, f: null })),
          ...(layers.tasks ? tasks : []).filter((t) => t.lat && t.lng && t.id !== taskSel).map((t) => ({ k: "t" as const, lat: t.lat, lng: t.lng, id: t.id, f: null })),
        ], (x2) => x2, () => false, span * 0.2).map((grp) => {
          const fr = grp.filter((g) => g.k === "f"), evN = grp.filter((g) => g.k === "e").length, tkN = grp.filter((g) => g.k === "t").length;
          return (
            <Marker key={"m" + grp[0].k + grp[0].id} coordinate={mid(grp)} zIndex={6} onPress={() => grp.length > 1 ? zoomInto(grp) : fly(grp[0].lat, grp[0].lng)}>
              {bubble(grp.length, (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {fr.length ? <View style={{ flexDirection: "row" }}>{fr.slice(0, 2).map((g, i) => <View key={g.id} style={{ marginLeft: i ? -10 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: fx.cream }}><Avatar name={g.f?.user?.full_name ?? "?"} path={g.f?.user?.avatar_path} id={g.id} size={24} /></View>)}</View> : null}
                  {evN ? <Icon name="cal" size={15} color={fx.ink} /> : null}
                  {tkN ? <T size={15} weight="black" color={fx.denim} style={{ fontFamily: fonts.displayBold } as object}>$</T> : null}
                </View>
              ))}
            </Marker>
          );
        }) : null}
        {(layers.pins ? pins.data ?? [] : []).map((p) => {
          const st = PIN_STOPS.find((s) => s.key === (p.kind === "lost" || p.kind === "found" ? "lf" : p.kind))!;
          return (
            <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} onPress={() => { clear(); setPinSel(p.id); snap(true); }} zIndex={pinSel === p.id ? 60 : 3}>
              <View style={{ width: 36, height: 36, borderRadius: 18, shadowColor: fx.shadowDeep, shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, backgroundColor: c[st.color] as string, alignItems: "center", justifyContent: "center" }}><Icon d={st.icon} size={18} color={fx.ink} /></View>
            </Marker>
          );
        })}
      </MapView>
      </View>

      {/* everything drawn over the map. behind the social card it is see-through and can't be touched */}
      <Animated.View pointerEvents={open ? "box-none" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: reveal ?? 1 }}>
      {/* top controls, floating on the map like the prototype. the back button can be dragged right to bring the chats back */}
      <Animated.View {...backPan.panHandlers} style={{ position: "absolute", left: wide ? 92 : 14, top: insets.top + (wide ? 18 : 12), transform: [{ translateX: backX }], opacity: backX.interpolate({ inputRange: [0, 160, 240], outputRange: [1, 1, 0.5], extrapolate: "clamp" }) }}>
        <Pressable accessibilityLabel="Back" onPress={close} style={round}><Icon name="back" size={18} color={fx.inkDark} /></Pressable>
      </Animated.View>
      {/* a school in more than one place: its areas sit between the two buttons, and the map flies to the one you pick */}
      {campus.areas.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ position: "absolute", left: 68, right: 68, top: insets.top + 17 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 2, flexGrow: 1, justifyContent: "center" }}>
          {places2.map((a, i) => (
            <Pressable key={a.name + i} accessibilityRole="button" accessibilityState={{ selected: areaAt === i }} onPress={() => goArea(i)} style={[{ height: 36, paddingHorizontal: 13, borderRadius: 18, justifyContent: "center" }, areaAt === i ? { backgroundColor: fx.ink } : glass]}>
              <T size={13} weight="bold" color={areaAt === i ? fx.cream : fx.inkDark} asis>{a.name.toLowerCase()}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {/* wandered off campus (looking at housing in town): one tap back. a school with several campuses has its own
          row of them up here instead */}
      {!campus.areas.length && !away && !awayAt && centre && Math.hypot((centre.lat - CAMPUS.latitude) * 1.36, centre.lng - CAMPUS.longitude) > 0.016 ? (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 68, right: 68, top: insets.top + 17, alignItems: "center" }}>
          <Pressable accessibilityRole="button" onPress={() => { flying.current = Date.now(); map.current?.animateToRegion?.({ ...CAMPUS, latitudeDelta: SPAN, longitudeDelta: SPAN }, 450); }}
            style={[{ height: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 6 }, glass]}>
            <Icon name="back" size={12} color={fx.inkDark} stroke={2.6} /><T size={13} weight="bold" color={fx.inkDark}>back to campus</T>
          </Pressable>
        </View>
      ) : null}
      <Pressable accessibilityLabel="Add" onPress={() => setPlus(true)} style={[round, { position: "absolute", right: 14, top: insets.top + 12 }]}><Icon name="plus" size={20} color={fx.inkDark} /></Pressable>
      <View style={[{ position: "absolute", right: 14, top: insets.top + 70, width: 46, borderRadius: 23, overflow: "hidden" }, glass]}>
        {friendsOn ? <><Pressable accessibilityLabel="Location sharing" onPress={() => setSeeOpen(true)} style={{ height: 50, alignItems: "center", justifyContent: "center" }}><Icon name={hidden ? "eye" : "pin"} size={19} color={hidden ? "#722C47" : fx.inkDark} /></Pressable>
        <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.3)" }} /></> : null}
        <Pressable accessibilityLabel="Back to you" onPress={async () => { const s2 = spot ?? (await currentSpot()); if (s2) { setSpot(s2); fly(s2.lat, s2.lng); } else toast("turn on location to find yourself"); }} style={{ height: 50, alignItems: "center", justifyContent: "center" }}><Icon name="send" size={18} color={fx.inkDark} /></Pressable>
      </View>

      {/* while the map itself is still drawing */}
      {!ready && open ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: fx.slate, alignItems: "center", justifyContent: "center", gap: 10, paddingBottom: 120 }}>
          <GooseBoat size={84} />
          <T size={14} weight="bold" color="#e9edf5">finding everyone…</T>
        </View>
      ) : null}
      {/* friends sharing from further away sit on the edge of the map, on the side they're actually on.
          tap one and the map jumps to them; "back to campus" brings you home. */}
      {ready && open && !away ? offCampus.slice(0, 6).map((l, i) => {
        const dx = (l.lng - CAMPUS.longitude) * 81.5, dy = (l.lat - CAMPUS.latitude) * 111;   // km east and north of campus
        const km = Math.hypot(dx, dy), ux = dx / km, uy = -dy / km;                             // screen y runs downward
        // pinned to the very edge of the screen, between the top buttons and the card, pointing the way they are
        const W = winRef.current, top = insets.top + 132, bot = winH - (TUCK + GAP) - 44, left = 30, right = W - 30;
        const cx = W / 2, cy = (top + bot) / 2, hw = (right - left) / 2, hh = (bot - top) / 2;
        const k = Math.min(hw / Math.max(Math.abs(ux), 0.001), hh / Math.max(Math.abs(uy), 0.001));
        const x = cx + ux * k, y = cy + uy * k + (i % 2 ? 40 : -40) * Math.floor((i + 1) / 2) * (Math.abs(ux) > Math.abs(uy) ? 1 : 0);
        const mi = km * 0.621;
        const deg = (Math.atan2(uy, ux) * 180) / Math.PI;
        return (
          <Pressable key={l.user_id} accessibilityLabel={`Jump to ${l.user?.full_name ?? "friend"}, ${mi < 10 ? mi.toFixed(1) : Math.round(mi)} miles away`} onPress={() => jumpTo(l)} hitSlop={8}
            style={({ pressed }) => ({ position: "absolute", left: Math.max(6, Math.min(W - 66, x - 30)), top: y - 22, width: 60, alignItems: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
            <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
              {/* a little arrow on the ring, pointing off the map toward them */}
              <View style={{ position: "absolute", width: 44, height: 44, alignItems: "flex-end", justifyContent: "center", transform: [{ rotate: `${deg}deg` }] }}>
                <View style={{ width: 0, height: 0, borderTopWidth: 5, borderBottomWidth: 5, borderLeftWidth: 7, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: "rgba(255,253,246,0.95)", marginRight: -4 }} />
              </View>
              <View style={{ borderRadius: rad.lg, opacity: 0.9, shadowColor: fx.shadowDeep, shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={34} /></View>
            </View>
            <View style={{ marginTop: 1, paddingHorizontal: 6, height: 17, borderRadius: 9, justifyContent: "center", backgroundColor: "rgba(31,26,24,0.6)" }}>
              <T size={10} weight="bold" color={fx.cream}>{mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi</T>
            </View>
          </Pressable>
        );
      }) : null}
      {friendsOn && ready && !away && !hintGone && (hidden || !spot) ? (
        // a small callout that points at the sharing button beside it, so "this" is never a mystery
        <View style={{ position: "absolute", right: 66, left: 14, top: insets.top + 74, justifyContent: "flex-end", flexDirection: "row", alignItems: "center" }}>
          <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 10, paddingRight: 4, minHeight: 42, borderRadius: rad.md, backgroundColor: "rgba(255,253,246,0.96)", shadowColor: fx.black, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 }}>
            <Icon name="eye" size={16} color="#722C47" />
            <Pressable accessibilityRole="button" style={{ flexShrink: 1, paddingVertical: 6 }} onPress={() => { dropHint(); setSeeOpen(true); }}>
              <T size={13} weight="bold" color={fx.inkDark}>friends can't see you</T>
              <T size={12} color={fx.inkSoft}>tap the pin to share where you are</T>
            </Pressable>
            <Pressable accessibilityLabel="Dismiss" hitSlop={8} onPress={dropHint} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={12} color={fx.inkDark} stroke={2.4} /></Pressable>
          </View>
          <View style={{ width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 8, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: "rgba(255,253,246,0.96)" }} />
        </View>
      ) : null}
      {ready && away ? (
        <Pressable accessibilityLabel="Back to campus" onPress={backHome} style={({ pressed }) => ({ position: "absolute", left: 14, top: insets.top + 64, height: 34, paddingLeft: 12, paddingRight: 12, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.94)", flexDirection: "row", alignItems: "center", gap: 7, transform: [{ scale: pressed ? 0.985 : 1 }], shadowColor: fx.black, shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } })}>
          <Icon name="back" size={13} color={fx.ink} />
          <T size={12.5} weight="bold" color={fx.ink}>back to campus</T>
        </Pressable>
      ) : null}
      {/* the sheet */}
      <Animated.View style={{ position: "absolute", left: 8, right: 8, ...(wide ? { width: "100%", maxWidth: POP_PAGE, marginHorizontal: "auto" as const } : null), bottom: GAP, height: h, borderTopLeftRadius: tuckP.interpolate({ inputRange: [0, 1], outputRange: [CORN.borderTopLeftRadius, 30] }), borderTopRightRadius: tuckP.interpolate({ inputRange: [0, 1], outputRange: [CORN.borderTopRightRadius, 30] }), borderBottomLeftRadius: tuckP.interpolate({ inputRange: [0, 1], outputRange: [CORN.borderBottomLeftRadius, 30] }), borderBottomRightRadius: tuckP.interpolate({ inputRange: [0, 1], outputRange: [CORN.borderBottomRightRadius, 30] }), backgroundColor: glossy ? "rgba(250,246,238,0.78)" : c.bg, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.6)", shadowColor: fx.black, shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: -8 }, overflow: "hidden", ...(glossy ? ({ backdropFilter: "blur(22px) saturate(1.6)", WebkitBackdropFilter: "blur(22px) saturate(1.6)" } as object) : null) }}>
        {/* a thin sheen along the top edge, the way the prototype's glass card catches the light */}
        <LinearGradient pointerEvents="none" colors={["rgba(255,255,255,0.5)", "rgba(255,255,255,0)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 46 }} />
        <Animated.View {...handle} style={{ height: tuckP.interpolate({ inputRange: [0, 1], outputRange: [30, 8] }), alignItems: "center", justifyContent: "center", overflow: "hidden" }}><Animated.View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: "rgba(78,68,64,0.28)", opacity: tuckP.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" }) }} /></Animated.View>
        {/* something on the map is open: it takes the whole card (no search bar), with a round close button, the way Apple Maps does */}
        {detail ? (
          <Animated.View style={{ position: "absolute", top: tuckP.interpolate({ inputRange: [0, 1], outputRange: [10, 16] }), right: 12, zIndex: 4 }}>
            <Pressable accessibilityLabel="Close" hitSlop={8} onPress={() => { const far = !!awayAt; clear(); settle(PEEK); if (far) backHome(); }} style={({ pressed }) => ({ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(78,68,64,0.12)", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              <Icon name="close" size={14} color={c.ink} stroke={2.6} />
            </Pressable>
          </Animated.View>
        ) : null}
        <View {...grip} style={detail ? { display: "none" } : undefined}>
        <Animated.View style={{ marginHorizontal: tuckP.interpolate({ inputRange: [0, 1], outputRange: [14, 6] }), height: 48, flexDirection: "row", alignItems: "center", gap: 8 }}>
        {/* the search sits right on the glossy card, no box of its own */}
        <View style={{ flex: 1, height: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8 }}>
          <Icon name="search" size={18} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} onFocus={() => snap(true)} placeholder="search people, events, tasks" placeholderTextColor={c.ph} autoCapitalize="none" onSubmitEditing={() => rec.remember(q)} onBlur={() => rec.remember(q)} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          {q ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ("")}><Icon name="close" size={15} color={c.muted2} /></Pressable>
            : null}
        </View>
        <Pressable accessibilityLabel="Choose what shows on the map" onPress={() => setLayerOpen(true)} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? "rgba(78,68,64,0.16)" : "rgba(78,68,64,0.08)" })}>
          <Icon name="layers" size={19} color={c.ink} />
          {Object.values(layersAll).every(Boolean) ? null : <View style={{ position: "absolute", top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} />}
        </Pressable>
        </Animated.View>
        </View>
        {/* tucked with something open: one centred line saying what it is. tap it and the card comes back up */}
        {detail ? (
          <Animated.View pointerEvents={tucked ? "auto" : "none"} style={{ position: "absolute", top: 8, left: 52, right: 52, height: 48, opacity: tuckP }}>
            <Pressable accessibilityLabel="Open the card" onPress={() => settle(openAt.current || OPEN)} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }}>
              {who ? <Avatar name={who.user?.full_name ?? "?"} path={who.user?.avatar_path} id={who.user?.id} size={32} />
                : ev ? <Icon name="cal" size={17} color={c.ink} />
                : selectedTask ? <Icon name={taskPay(selectedTask).startsWith("$") ? "dollar" : "heart"} size={17} color={c.ink} />
                : <Icon name="pin" size={17} color={c.ink} />}
              <T size={16.5} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{who ? who.user?.full_name : ev ? ev.title : selectedTask ? selectedTask.title : selectedPin?.body ?? "pin"}</T>
            </Pressable>
          </Animated.View>
        ) : null}
        <Animated.View {...body} style={{ flex: 1, opacity: detail ? tuckP.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" }) : 1 }}>
        <ScrollView scrollEnabled={full} onScroll={(e) => { scrollTop.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 14, paddingBottom: 40 + FOOT, gap: 12 }}>
          {!q.trim() && rec.recent.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              {rec.recent.map((r) => <Pressable hitSlop={8} key={r} accessibilityLabel={`Search ${r}`} onPress={() => { setQ(r); snap(true); }} style={{ height: 28, paddingHorizontal: 11, borderRadius: rad.sm, ...pol(c, c.soft), justifyContent: "center" }}><T size={12.5} weight="bold" asis>{r}</T></Pressable>)}
              <Pressable accessibilityLabel="Clear recent searches" hitSlop={8} onPress={rec.clear} style={{ paddingHorizontal: 6 }}><T size={12} weight="bold" color={c.muted2}>clear</T></Pressable>
            </View>
          ) : null}
          {q.trim() ? (
            found.length ? found.map((f) => (
              <Pressable key={f.key} onPress={() => { rec.remember(q); setQ(""); f.go(); }} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card })}>
                <T size={15} weight="bold" asis lines={1}>{f.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{f.sub}</T>
              </Pressable>
            )) : <T size={14} color={c.muted2}>nothing on the map matches that</T>
          ) : who ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={{ borderRadius: 40, borderWidth: 3, borderColor: c.rose }}><Avatar name={who.user?.full_name ?? "?"} path={who.user?.avatar_path} id={who.user?.id} size={66} /></View>
                <Pressable style={{ flex: 1, gap: 3 }} onPress={() => router.push(`/u/${who.user_id}`)}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><T size={21} weight="display" asis lines={1}>{who.user?.full_name}</T><Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></View>
                  <T size={14} color={c.muted2} asis lines={1}>{whereText(who)} · {ago(who.updated_at)}</T>
                </Pressable>
                {who.user?.id ? <CloseFriendChip userId={who.user.id} name={who.user.full_name ?? "them"} /> : null}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1.45, flexDirection: "row", height: 62, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.ink }}>
                  <Pressable accessibilityLabel="On my way" onPress={() => say(who, "on my way", "told them you're on your way")} style={{ flex: 1.3, alignItems: "center", justifyContent: "center", gap: 3 }}><Icon name="pin" size={17} color={c.bg} /><T size={13} weight="bold" color={c.bg}>on my way</T></Pressable>
                  <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.18)" }} />
                  <View style={{ flex: 1 }}>
                    <Pressable accessibilityLabel="In 30 minutes" onPress={() => say(who, "there in 30", "told them 30 minutes")} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>in 30</T></Pressable>
                    <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.18)" }} />
                    <Pressable accessibilityLabel="Later" onPress={() => say(who, "i'll come by later", "told them later")} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>later</T></Pressable>
                  </View>
                </View>
                <Pressable accessibilityLabel="Message" onPress={async () => { try { router.push(`/chat/${await api.startDm(who.user_id)}`); } catch (e) { toast(friendlyError(e)); } }} style={[tile, { flex: 1 }]}><Icon name="dm" size={18} color={c.ink} /><T size={13} weight="bold">message</T></Pressable>
                <Pressable accessibilityLabel="Invite" onPress={() => setInviteFor(who)} style={[tile, { flex: 1 }]}><Icon name="cal" size={18} color={c.ink} /><T size={13} weight="bold">invite</T></Pressable>
              </View>
              {together.length ? (
                <View style={{ gap: 4 }}>
                  <T size={17} weight="display">here together</T>
                  {together.map((l) => (
                    <Pressable key={l.user_id} onPress={() => openFriend(l)} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 }}>
                      <Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={46} />
                      <View style={{ flex: 1 }}><T size={15.5} weight="bold" asis>{l.user?.full_name}</T><T size={13} color={c.muted2} asis>at {l.place_name} · {ago(l.updated_at)}</T></View>
                      <Icon name="chevron" size={14} color={c.muted} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : ev ? (
            <>
              <View style={{ height: 210, borderRadius: rad.xl, overflow: "hidden", backgroundColor: c.pink, justifyContent: "flex-end" }}>
                {ev.cover_path ? <Image source={{ uri: publicUrl("media", ev.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                <Pressable accessibilityLabel="Share" onPress={() => setSharing({ title: ev.title, link: evLink(ev) })} style={{ position: "absolute", left: 12, top: 12, width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(243,236,224,0.9)", alignItems: "center", justifyContent: "center" }}><Icon name="share" size={17} color={fx.ink} /></Pressable>
              </View>
              <Pressable onPress={() => router.push(evLink(ev) as never)} style={{ alignItems: "center", marginTop: -4 }}>
                <T size={23} weight="display" asis center>{ev.title}</T>
                <T size={14} color={c.muted2} asis center>{ev.org?.name ?? ev.host?.full_name ?? "on campus"}</T>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable accessibilityLabel="I'm going" onPress={async () => { if (going[ev.id]) return; setGoing({ ...going, [ev.id]: true }); try { await api.rsvp(ev.id, "going"); firstDuck("going"); feed.refetch(); } catch (e) { setGoing((g) => ({ ...g, [ev.id]: false })); toast(friendlyError(e)); } }} style={[tile, { flex: 1, ...pol(c, c.ink), borderColor: c.ink }]}><Icon name="check" size={18} color={c.bg} /><T size={13} weight="bold" color={c.bg}>{going[ev.id] ? "going" : "i'm going"}</T></Pressable>
                <Pressable accessibilityLabel="Directions" onPress={() => ev.lat ? Linking.openURL(`https://maps.apple.com/?daddr=${ev.lat},${ev.lng}&dirflg=w`).catch(() => {}) : toast("no location on this one")} style={[tile, { flex: 1 }]}><Icon name="pin" size={18} color={c.ink} /><T size={13} weight="bold">walk there</T></Pressable>
                <Pressable accessibilityLabel="Send" onPress={() => setSharing({ title: ev.title, link: evLink(ev) })} style={[tile, { flex: 1 }]}><Icon name="send" size={18} color={c.ink} /><T size={13} weight="bold">send</T></Pressable>
              </View>
              <View style={{ flexDirection: "row" }}>
                <View style={{ flex: 1, alignItems: "center" }}><T size={12.5} color={c.muted2}>when</T><T size={18} weight="bold" color={c.roseInk}>{short(ev.starts_at)}</T></View>
                <View style={{ width: 1, backgroundColor: c.div }} />
                <View style={{ flex: 1, alignItems: "center" }}><T size={12.5} color={c.muted2}>where</T><T size={18} weight="bold" asis lines={1}>{ev.location_name ?? "on campus"}</T></View>
              </View>
            </>
          ) : selectedTask ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T size={12.5} weight="black" color={c.roseInk}>paid task{selectedTask.lat ? "" : " · no exact spot on the map"}</T>
                  <T size={19} weight="display" asis>{selectedTask.title}</T>
                  <T size={13} color={c.muted2} asis>{[selectedTask.kind === "pickup" && selectedTask.from_name ? `${selectedTask.from_name} → ${selectedTask.to_name ?? ""}` : selectedTask.location_name, selectedTask.est_minutes ? `~${selectedTask.est_minutes} min` : null, selectedTask.poster?.full_name ? "from " + firstName(selectedTask.poster.full_name) : null].filter(Boolean).join(" · ")}</T>
                </View>
                <T size={24} weight="display" color={c.money}>{taskPay(selectedTask)}</T>
              </View>
              {/* more than one task in this building: step between them here (tapping the pin again does too) */}
              {(() => {
                const here = tasks.filter((t) => t.lat && t.lng && Math.abs(t.lat - selectedTask.lat) < 0.00025 && Math.abs(t.lng - selectedTask.lng) < 0.00035);
                if (here.length < 2) return null;
                const i = Math.max(0, here.findIndex((t) => t.id === selectedTask.id));
                const go = (d: number) => { const n = here[(i + d + here.length) % here.length]; setTaskSel(n.id); };
                return (
                  <Row gap={8}>
                    <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>{i + 1} of {here.length} tasks here</T>
                    <Pressable accessibilityLabel="Previous task here" onPress={() => go(-1)} style={{ width: 36, height: 32, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="back" size={14} color={c.ink} /></Pressable>
                    <Pressable accessibilityLabel="Next task here" onPress={() => go(1)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, c.ink), flexDirection: "row", alignItems: "center", gap: 6 }}><T size={13} weight="bold" color={c.bg}>next</T><Icon name="chevron" size={12} color={c.bg} /></Pressable>
                  </Row>
                );
              })()}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button label="open task" style={{ flex: 1 }} onPress={() => router.push(`/task/${selectedTask.id}`)} />
                <Button label="close" kind="outline" style={{ flex: 1 }} onPress={clear} />
              </View>
            </>
          ) : selectedPin ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><View style={{ flex: 1 }}><T size={19} weight="display" asis>{selectedPin.body}</T><T size={13} color={c.muted2} asis>{selectedPin.location_name ?? "nearby"} · {agoSaid(selectedPin.created_at)}</T></View></View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button label="thanks!" kind="soft" style={{ flex: 1 }} onPress={async () => { try { await api.thankPin(selectedPin.id); toast("sent"); clear(); } catch (er) { toast(friendlyError(er)); } }} />
                <Button label={canMod ? "remove · mods" : "report"} kind="outline" style={{ flex: 1 }} onPress={async () => { try { if (canMod) { await api.modRemove("pin", selectedPin.id); toast("removed"); pins.refetch(); } else { await api.report("pin", selectedPin.id, "other"); toast("reported"); } clear(); } catch (er) { toast(friendlyError(er)); } }} />
              </View>
            </>
          ) : listAll ? (
            <>
              <Pressable onPress={() => setListAll(false)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="back" size={13} color={c.muted2} /><T size={14} color={c.muted2}>everything nearby</T></Pressable>
              <T size={19} weight="display">{today.length} thing{today.length === 1 ? "" : "s"} happening today</T>
              {today.map((e) => (
                <Pressable key={e.key} onPress={() => openEvent(e)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.xl, backgroundColor: pressed ? c.press : c.card })}>
                  <View style={{ width: 54, height: 54, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.pink }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
                  <View style={{ flex: 1 }}><T size={15.5} weight="bold" asis lines={1}>{e.title}</T><T size={13} color={c.muted2} asis lines={2}>{short(e.starts_at)} · {e.location_name ?? "on campus"}{e.org?.name ? " · " + e.org.name : ""}</T></View>
                  <Pressable accessibilityLabel="I'm going" onPress={async () => { if (going[e.key]) return; setGoing({ ...going, [e.key]: true }); try { if (e.date_id) await api.dateRsvp(e.date_id, true); else await api.rsvp(e.id, "going"); firstDuck("going"); feed.refetch(); } catch (er) { setGoing((g) => ({ ...g, [e.key]: false })); toast(friendlyError(er)); } }} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, justifyContent: "center", ...pol(c, going[e.id] ? c.ink : c.soft)}}><T size={13} weight="bold" color={going[e.id] ? c.bg : c.ink}>{going[e.id] ? "going" : "i'm going"}</T></Pressable>
                </Pressable>
              ))}
              {!today.length ? <T size={14} color={c.muted2}>nothing on the calendar today yet</T> : null}
            </>
          ) : (
            <>
              {friendsOn ? <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Pressable accessibilityLabel="Choose a group" onPress={() => setGroupMenu(!groupMenu)} style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1 }}>
                  <T size={19} weight="display" asis>{group ? chatGroups.find((g) => g.id === group)?.name ?? "group" : "all friends"}</T>
                  <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View>
                </Pressable>
                {allOut && !group ? <Pressable hitSlop={10} onPress={() => setAllOut(false)}><T size={13} weight="bold" color={c.muted2}>show fewer</T></Pressable> : <T size={13} weight="bold" color={c.muted2}>{shown.length} out</T>}
              </View> : null}
              {groupMenu ? (
                <View style={{ borderRadius: rad.lg, backgroundColor: c.card, paddingVertical: 6, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } }}>
                  {[{ id: null as string | null, name: "all friends" }, ...chatGroups].map((g) => (
                    <Pressable key={g.id ?? "all"} onPress={() => { setGroup(g.id); setGroupMenu(false); }} style={{ flexDirection: "row", alignItems: "center", height: 46, paddingHorizontal: 16 }}>
                      <T size={15.5} weight={group === g.id ? "bold" : "regular"} asis style={{ flex: 1 }}>{g.name}</T>
                      {group === g.id ? <Icon name="check" size={15} color={c.ink} stroke={2.6} /> : g.id ? <Pressable accessibilityLabel="Open the chat" hitSlop={10} onPress={() => router.push(`/chat/${g.id}`)}><Icon name="chat" size={14} color={c.muted2} /></Pressable> : null}
                    </Pressable>
                  ))}
                  <View style={{ height: 1, backgroundColor: c.div, marginHorizontal: 14 }} />
                  <T size={12.5} color={c.muted2} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>your group chats show up here. a new group chat is a new group.</T>
                </View>
              ) : null}
              {shown.length ? (
                group || allOut ? shown.map((l) => (
                  <Pressable key={l.user_id} onPress={() => (isAway(l) ? jumpTo(l) : openFriend(l))} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, opacity: isAway(l) ? 0.6 : 1 }}>
                    <Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={48} />
                    <View style={{ flex: 1 }}><T size={16} weight="bold" asis>{l.user?.full_name}</T><T size={13.5} color={c.muted2} asis lines={1}>{isAway(l) ? "off campus" : l.place_name ? `at ${l.place_name}` : "on campus"}</T></View>
                    <T size={13} weight="bold" color={c.muted2}>{ago(l.updated_at)}</T>
                  </Pressable>
                )) : (
                  <ScrollView horizontal scrollEnabled={!vdrag} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 14 }}>
                    {shown.slice(0, ROW_MAX).map((l) => (
                      <Pressable key={l.user_id} onPress={() => (isAway(l) ? jumpTo(l) : openFriend(l))} style={{ width: 70, alignItems: "center", gap: 2, opacity: isAway(l) ? 0.55 : 1 }}>
                        <View style={{ borderRadius: 36, borderWidth: 3, borderColor: "#f3e6d6" }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={58} /></View>
                        <T size={13} weight="bold" asis lines={1}>{firstName(l.user?.full_name)}</T>
                        <T size={11.5} color={c.muted2} asis lines={1}>{isAway(l) ? "off campus" : whereText(l)}</T>
                      </Pressable>
                    ))}
                    {shown.length > ROW_MAX ? (
                      <Pressable accessibilityLabel="See everyone who's out" onPress={() => { setAllOut(true); snap(true); }} style={{ width: 70, alignItems: "center", gap: 2 }}>
                        <View style={{ width: 64, height: 64, borderRadius: 32, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={16} weight="black">+{shown.length - ROW_MAX}</T></View>
                        <T size={13} weight="bold" lines={1}>see all</T>
                      </Pressable>
                    ) : null}
                  </ScrollView>
                )
              ) : !friendsOn ? null : <T size={14} color={c.muted2}>{hidden ? "you're in ghost mode · friends who share will still show here" : "nobody's sharing right now"}</T>}
              <Pressable onPress={() => { setListAll(true); snap(true); }}><T size={19} weight="display">happening near you</T></Pressable>
              <ScrollView horizontal scrollEnabled={!vdrag} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}>
                {today.slice(0, 6).map((e) => (
                  <Pressable key={e.key} onPress={() => openEvent(e)} style={{ width: 150, height: 150, borderRadius: rad.xl, overflow: "hidden", backgroundColor: c.pink, justifyContent: "flex-end", padding: 10 }}>
                    {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.22)" }} />
                    <View style={{ position: "absolute", left: 8, top: 8, paddingHorizontal: 8, height: 22, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(80,70,66,0.75)" }}><T size={11.5} weight="bold" color={fx.cream}>{short(e.starts_at)}</T></View>
                    <T size={15} weight="bold" color={fx.cream} asis lines={2}>{e.title}</T>
                  </Pressable>
                ))}
                {tasks.slice(0, 4).map((t) => (
                  <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} style={{ width: 150, height: 150, borderRadius: rad.xl, overflow: "hidden", backgroundColor: "#d9bd92", justifyContent: "flex-end", padding: 10 }}>
                    <View style={{ position: "absolute", left: 8, top: 8, paddingHorizontal: 8, height: 22, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(80,70,66,0.75)" }}><T size={11.5} weight="bold" color={fx.cream}>{taskPay(t)}</T></View>
                    <View style={{ position: "absolute", right: 8, top: 8, paddingHorizontal: 8, height: 22, borderRadius: rad.sm, justifyContent: "center", backgroundColor: fx.cream }}><T size={11} weight="bold" color="#6B4A1A">paid task</T></View>
                    <T size={15} weight="bold" color={fx.cream} asis lines={3}>{t.title}</T>
                  </Pressable>
                ))}
              </ScrollView>
              {!today.length && !tasks.length ? <T size={14} color={c.muted2}>nothing nearby yet · post something and it lands here</T> : null}
            </>
          )}
        </ScrollView>
        </Animated.View>
      </Animated.View>
      </Animated.View>

      <Sheet open={layerOpen} onClose={() => setLayerOpen(false)} title="on the map" sub="pick what shows up. your friends still see you either way.">
        {([["friends", "friends", "people", "where your friends are right now"], ["events", "events", "cal", "what's on today"], ["tasks", "tasks", "dollar", "paid help wanted nearby"], ["pins", "pins", "pin", "lost and found, free stuff, notes"]] as const).filter(([k]) => k !== "friends" || friendsOn).map(([k, name, icon, sub]) => (
          <Pressable key={k} accessibilityRole="switch" accessibilityState={{ checked: layers[k] }} onPress={() => flip(k)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 36, height: 36, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={17} color={c.ink} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="bold">{name}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
            <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: layers[k] ? c.ink : c.line, alignItems: layers[k] ? "flex-end" : "flex-start" }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: fx.cream }} /></View>
          </Pressable>
        ))}
        <Button kind="soft" label="see everything as a list" onPress={() => { setLayerOpen(false); clear(); setListAll(true); snap(true); }} />
      </Sheet>
      <Sheet open={!!inviteFor} onClose={() => setInviteFor(null)} title={inviteFor ? `invite ${(inviteFor.user?.full_name ?? "them").split(" ")[0]}` : "invite"} sub="send one of the events you've saved">
        {(() => {
          const evs = ((saves.data ?? []) as any[]).filter((w) => w.kind !== "task" && w.kind !== "hours" && w.kind !== "plan" && new Date(w.at).getTime() > Date.now() - 2 * 36e5).slice(0, 12);
          if (saves.isLoading) return <T size={13.5} color={c.muted2}>loading…</T>;
          if (!evs.length) return (
            <View style={{ gap: 10 }}>
              <T size={15} weight="bold">no saved events yet</T>
              <T size={13} color={c.muted2}>save something you're going to, then send it here. or make your own.</T>
              <Row gap={8}>
                <Button kind="soft" label="browse events" style={{ flex: 1 }} onPress={() => { setInviteFor(null); router.navigate("/"); }} />
                <Button label="create one" style={{ flex: 1 }} onPress={() => { setInviteFor(null); router.push("/compose?kind=event"); }} />
              </Row>
            </View>
          );
          return evs.map((w) => (
            <Pressable key={w.key ?? w.id} onPress={async () => { const who_ = inviteFor; setInviteFor(null); try { const th = await api.startDm(who_.user_id); await api.shareEvent(th, w.id); toast(`sent to ${(who_.user?.full_name ?? "them").split(" ")[0]}`); } catch (e) { toast(friendlyError(e)); } }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              <View style={{ width: 44, height: 44, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.blueTint, alignItems: "center", justifyContent: "center" }}>
                {publicUrl("media", w.cover) ? <Image source={{ uri: publicUrl("media", w.cover)! }} style={{ width: 44, height: 44 }} contentFit="cover" /> : <Icon name="cal" size={18} color={c.blueInk} />}
              </View>
              <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{w.title}</T><T size={12} color={c.muted2} asis lines={1}>{new Date(w.at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · {clock(new Date(w.at))}{w.where ? " · " + w.where : ""}</T></View>
              <Icon name="send" size={16} color={c.ink} />
            </Pressable>
          ));
        })()}
      </Sheet>
      <Sheet open={seeOpen} onClose={() => setSeeOpen(false)} title="what friends see" sub="change it anytime. nobody's told.">
        {/* three plain multiple-choice questions: each row has a round button that fills when it's yours */}
        {(() => {
          const radio = (on: boolean) => <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 0 : 1.5, borderColor: c.grey1, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>;
          const row = (key: string, icon: IconName, title: string, sub: string, on: boolean, go: () => void, last = false) => (
            <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={go}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 12, ...pol(c, pressed ? c.press : on ? c.soft : "transparent"), borderBottomWidth: last ? 0 : 1, borderBottomColor: c.div })}>
              <View style={{ width: 36, height: 36, borderRadius: rad.md, ...pol(c, on ? c.ink : c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={17} color={on ? c.bg : c.ink} /></View>
              <View style={{ flex: 1 }}><T size={15} weight="bold">{title}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
              {radio(on)}
            </Pressable>
          );
          const card = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" as const };
          const off = !!(me.data) && (me.data).share_off_campus === false;
          return (
            <>
              <T size={13} weight="black" color={c.muted}>share my location</T>
              <View style={card}>
                {row("friends", "pin", "on", "while rally is open", !hidden && !(until > Date.now()), () => share(me.data?.location_mode === "groups" ? "groups" : "friends", null))}
                {row("hour", "clock", "for an hour", "then it turns off by itself", !hidden && until > Date.now(), () => share(me.data?.location_mode === "groups" ? "groups" : "friends", 1))}
                {row("off", "eye", "ghost", "nobody sees you", hidden, () => share("off", null), true)}
              </View>
              {hidden ? null : (
                <>
                  <T size={13} weight="black" color={c.muted}>who sees it</T>
                  <View style={card}>
                    {row("all", "people", "all friends", "everyone you're friends with", me.data?.location_mode !== "groups", () => share("friends", null))}
                    {row("groups", "star", "close friends", (groups.data ?? []).length ? "only the lists you pick" : "make a list first", me.data?.location_mode === "groups", () => ((groups.data ?? []).length ? share("groups", null) : (setSeeOpen(false), router.push("/location-groups"))), true)}
                  </View>
                  <T size={13} weight="black" color={c.muted}>off campus</T>
                  <View style={card}>
                    {row("offon", "map", "show me off campus too", "home, town, a trip", !off, async () => { try { await api.setShareOffCampus(true); me.refetch(); } catch (e) { toast(friendlyError(e)); } })}
                    {row("offoff", "home", "only on campus", "off the map while you're away · back when you're on campus", off, async () => { try { await api.setShareOffCampus(false); me.refetch(); locs.refetch(); toast("only on campus now"); } catch (e) { toast(friendlyError(e)); } }, true)}
                  </View>
                  {/* how often it updates, and what that costs your battery */}
                  <Row gap={8} style={{ alignItems: "flex-start", paddingHorizontal: 2 }}>
                    <Icon name="clock" size={14} color={c.muted2} />
                    <T size={12.5} color={c.muted2} style={{ flex: 1 }} asis>{Platform.OS === "web"
                      ? "your spot updates when you open the map, never in the background, so it costs no battery. friends see when it was last updated."
                      : locLevel === "always" ? "it only updates after you've moved about a block, and rests while you're still, so it's easy on your battery."
                      : "it updates while rally is open. to keep it current when it's closed, set location to \"always\" in settings · it's light on battery: only when you've moved a block."}</T>
                  </Row>
                </>
              )}
            </>
          );
        })()}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Where you are" value={atName} onChangeText={setAtName} placeholder="i'm at… · e.g. the union" placeholderTextColor={c.ph} maxLength={40} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          </View>
          <Pressable accessibilityLabel="Set where you are" disabled={!atName.trim()} onPress={async () => { try { await api.setPlaceName(atName); setAtName(""); setSeeOpen(false); locs.refetch(); toast("updated · friends see where you are"); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 44, paddingHorizontal: 16, borderRadius: rad.md, ...pol(c, c.ink), justifyContent: "center", opacity: atName.trim() ? 1 : 0.4 }}><T size={14} weight="bold" color={c.bg}>set</T></Pressable>
        </View>
        {/* who can see you right now, and which of them share back: so you decide if you mind one-way */}
        {!hidden ? (() => {
          const inGroups = new Set([...(groups.data ?? []).filter((g) => g.active).flatMap((g) => (g.members ?? []).map((m) => m.user_id)),
            ...((threadsQ.data ?? []) as api.ThreadRow[]).filter((t) => t.kind === "group" && t.members.some((m) => m.user?.id === me.data?.id && m.share_location)).flatMap((t) => t.members.map((m) => m.user?.id))]);
          const viewers = (friendList.data ?? []).filter((f) => me.data?.location_mode !== "groups" || inGroups.has(f.id));
          const back = new Set(((locs.data ?? []) as any[]).map((l) => l.user_id));
          return viewers.length ? (
            <View style={{ gap: 6 }}>
              <Row><T size={14} weight="bold" style={{ flex: 1 }}>who can see you</T><T size={12.5} color={c.muted2}>{viewers.filter((v) => back.has(v.id)).length} of {viewers.length} share back</T></Row>
              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled>
                {viewers.map((v) => (
                  <Row key={v.id} gap={10} style={{ minHeight: 44 }}>
                    <Avatar name={v.full_name} path={v.avatar_path} id={v.id} size={30} />
                    <T size={14} weight="semi" asis lines={1} style={{ flex: 1 }}>{v.full_name}</T>
                    {back.has(v.id) ? <Tag tone="neutral">shares with you</Tag> : null}
                  </Row>
                ))}
              </ScrollView>
              {me.data?.location_mode !== "groups" ? <T size={12} color={c.muted2}>to leave someone out, switch to close friends and pick who's in.</T> : <Pressable onPress={() => { setSeeOpen(false); router.push("/location-groups"); }}><T size={12.5} weight="bold" color={c.roseInk}>change who's in your close friends</T></Pressable>}
            </View>
          ) : null;
        })() : null}
        <T size={12.5} color={c.muted2}>only people you've added as friends ever see this. blocked people never do.</T>
      </Sheet>
      <Sheet open={plus} onClose={() => setPlus(false)} title="add to the map">
        <Button icon="pin" label="drop a pin · free food, lost and found" onPress={() => { setPlus(false); router.push("/compose?kind=pin"); }} />
        <Button kind="soft" label="save this spot" onPress={() => { setPlus(false); if (!spot) { toast("turn on location to save a spot"); return; } setPlaceName(""); setPlaceOpen(true); }} />
        {(places.data ?? []).map((pl) => (
          <View key={pl.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Pressable style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }} onPress={() => { setPlus(false); fly(pl.lat, pl.lng); }}><Icon name="save" size={15} color={c.roseInk} /><T size={15} weight="bold" asis>{pl.name}</T></Pressable>
            <Pressable accessibilityLabel={`Remove ${pl.name}`} hitSlop={10} onPress={async () => { try { await api.removePlace(pl.id); places.refetch(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="trash" size={16} color={c.muted2} /></Pressable>
          </View>
        ))}
        <Button kind="outline" label="new friend group" onPress={() => { setPlus(false); router.push("/location-groups"); }} />
      </Sheet>
      <Sheet open={placeOpen} onClose={() => setPlaceOpen(false)} title="save this spot" sub="a shortcut to where you are right now · only you see it">
        <View style={{ height: 48, borderRadius: rad.md, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
          <TextInput maxFontSizeMultiplier={1.3} value={placeName} onChangeText={setPlaceName} placeholder="name it · e.g. my dorm" placeholderTextColor={c.ph} maxLength={40} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        <Button label="save" disabled={!placeName.trim()} onPress={async () => { try { await api.savePlace(placeName, spot!.lat, spot!.lng); setPlaceOpen(false); places.refetch(); toast("saved"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
    </View>
  );
}
