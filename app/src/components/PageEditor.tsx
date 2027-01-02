// The full-screen page editor: a club's page (its officers, or the rally team before anyone claims it) and a booking
// page. You change things right where they are: the top and the about are typed on, a block opens in place on a phone, and
// on a computer it's laid out like Canva. Changes save as a draft as you go; publishing makes them live.
import { PageSettings } from "@/components/PageSettings";
import { atOf, withAt } from "@/components/Pix";
import { PhoneFrame } from "@/components/PhoneFrame";
import type { HeadPic } from "@/components/OrgBlocks";
import { framePhoto } from "@/lib/pickPhoto";
import { publicUrl } from "@/lib/supabase";
import { bareTop, MANY } from "@/lib/vibes";
import { RichBox } from "@/components/Runs";
import { fontOf, headLook, moveParts, pending, step as doing, withHead } from "@/lib/textLook";
import { isDark } from "@/lib/isDark";
import { Shade, shaded } from "@/lib/shade";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Animated, Dimensions, Easing, Platform, Pressable, ScrollView, TextInput, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { freeScroll, holdScroll, swallowTap } from "@/components/gestures";
import { Icon, type IconName } from "@/components/Icon";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { VibePage } from "@/components/Vibe";
import { alignOf, Cover, CoverName, CoverPage, faceOf, SCRIPT } from "@/components/Cover";
import { paintOf, vibeOf } from "@/lib/vibes";
import { ActionList, BackArrow, Button, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import type { BlockKind, OrgPage } from "@/lib/api";
import { pickPhoto } from "@/lib/pickPhoto";
import { pickMedia } from "@/lib/pickMedia";
import { ownClip, linkFor, navTabs } from "@/lib/orgBlocks";
import { friendlyError, uploadImage, uploadVideo } from "@/lib/supabase";
import { fonts, fx, rad, useColors } from "@/lib/theme";
import { useTitle } from "@/lib/title";
import { useWide, PreviewWide } from "@/lib/wide";

/** The top of a page: its picture, with the name and a line or two over it in cream. */
export function PageTop({ banner, avatar, name, sub, line, height = 230, mark }: { banner: ReactNode; avatar: ReactNode; name: string; sub?: string | null; line?: string | null; height?: number; /** a small star before the line (a booking page's proof) */ mark?: boolean }) {
  return (
    <View style={{ height, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end" }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{banner}</View>
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.12)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.78)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View pointerEvents="none" style={{ padding: 16, gap: 9 }}>
        <Row gap={12}>
          {avatar}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={26} weight="display" asis lines={2} color={fx.creamWarm} style={{ lineHeight: 30 }}>{name}</T>
            {sub ? <T size={14.5} weight="bold" asis lines={2} color={fx.creamWarm}>{sub}</T> : null}
          </View>
        </Row>
        {line ? <Row gap={7}>{mark ? <Icon name="star" size={15} color={fx.creamWarm} solid /> : null}<T size={15.5} weight="black" asis lines={2} color={fx.creamWarm} style={{ flex: 1 }}>{line}</T></Row> : null}
      </View>
    </View>
  );
}

/** One line to fill in. `on` puts it on the photo itself; the rest sit with the page's basics. */
export type TopField = { key: string; label: string; ph: string; max: number; plain?: boolean; on?: "name" | "line" };

/** Words typed straight onto the page: they save a moment after you stop, or when you leave them. */
function Words({ value, save, wait = true, min = 0, children }: { value: string; save: (v: string) => void; /** only save on leaving (a handle isn't one until it's finished) */ wait?: boolean; min?: number; children: (v: string, set: (t: string) => void, done: () => void) => ReactNode }) {
  const [v, setV] = useState(value);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null), sent = useRef(value), cur = useRef(value), saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => { if (cur.current === sent.current) { setV(value); cur.current = value; sent.current = value; } }, [value]);
  const go = () => { if (t.current) clearTimeout(t.current); if (cur.current === sent.current || cur.current.trim().length < min) return false; sent.current = cur.current; saveRef.current(cur.current.trim()); return true; };
  const goRef = useRef(go); goRef.current = go;
  useEffect(() => { const f = () => goRef.current(); pending.add(f); return () => { pending.delete(f); f(); }; }, []);
  return <>{children(v, (x) => { cur.current = x; setV(x); if (t.current) clearTimeout(t.current); if (wait) t.current = setTimeout(() => goRef.current(), 1000); }, go)}</>;
}

type EditorProps = {
  /** their profile picture: the cover until there's a photo */ face?: string | null;
  title: string; /** settings that aren't on the page (its link, taking bookings) */ above?: ReactNode;
  /** where its draft is kept: whose page it is */ kind: "org" | "creator" | "booking";
  org: { id: string; name: string }; page: OrgPage; onSave: (p: OrgPage) => Promise<void>; events?: { id: string; title: string; starts_at: string }[];
  /** the top as visitors see it, and its picture on its own */ top: (x: Seen) => ReactNode; banner: (x: Seen) => ReactNode; name: string; sub?: string; avatar: ReactNode; fields: TopField[]; values: Record<string, string>; /** what kind it is */ extra?: ReactNode;
  /** things at the top, by field */ onTop: (v: Record<string, string>) => Promise<unknown>; onLogo: (path: string) => Promise<unknown>;
  about: string; aboutPh: string; aboutMax: number; onAbout: (t: string) => Promise<unknown>;
  /** adding to a block that fills itself (events) */ acts?: Partial<Record<BlockKind, [string, () => void]>>;
  /** hand out its link, and open it */ onShare?: () => void; onSee?: () => void;
};
/** the page as it stands in the editor */
export type Seen = { page: OrgPage; values: Record<string, string> };
type Draft = { page?: OrgPage; top?: Record<string, string>; about?: string };
/** Changes stay a draft, saved as you go and shared with everyone who can edit the page, until somebody publishes.
 *  Its handle, small picture and kind aren't part of that: they change right away. */
export function PageEditor(p: EditorProps) {
  const toast = useToast(), key = `${p.kind}:${p.org.id}`;
  const [draft, setDraft] = useState<Draft | null>(null), [state, setState] = useState<"saved" | "saving" | "publishing">("saved");
  const past = useRef<Draft[]>([]), next = useRef<Draft[]>([]), step = useRef<{ at: number; k: string }>({ at: 0, k: "" }), [rev, setRev] = useState(0), settle = useRef<() => void>(() => {});
  const now = useRef<Draft>({}), timer = useRef<ReturnType<typeof setTimeout> | null>(null), sends = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { let on = true; api.pageDraft(p.kind, p.org.id).then((d) => { if (on) { now.current = (d as Draft) ?? {}; setDraft(now.current); } }, () => { if (on) setDraft({}); }); return () => { on = false; }; }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } const d = now.current; setState("saving"); const go = () => api.pageDraftSave(p.kind, p.org.id, Object.keys(d).length ? d : null); return (sends.current = sends.current.then(go, go).then(() => { if (now.current === d) setState("saved"); }, (e) => { setState("saved"); toast(friendlyError(e)); })); };
  const later = () => { setState("saving"); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { void send(); }, 700); };
  const put = (x: Draft) => {
    // typing in one place is one step to undo, not one a letter
    const k = doing.k || Object.keys(x).join(), t = Date.now(); if (k !== step.current.k || t - step.current.at > 900) { past.current = [...past.current.slice(-79), now.current]; } step.current = { at: t, k }; next.current = [];
    now.current = { ...now.current, ...x }; setDraft(now.current); later(); };
  const flush = () => { for (const f of pending) f(); };
  const jump = (from: { current: Draft[] }, to: { current: Draft[] }) => {
    flush();   // and so does the name, if it was
    settle.current();   // a block still being typed in counts as done first
    setTimeout(() => { const d = from.current.pop(); if (!d) return; to.current = [...to.current, now.current]; now.current = d; step.current = { at: 0, k: "" }; setDraft(d); setRev((n) => n + 1); later(); }, 40);
  };
  const undo = () => jump(past, next), redo = () => jump(next, past), keys = useRef({ undo, redo }); keys.current = { undo, redo };
  useEffect(() => {
    if (typeof window === "undefined" || !window.addEventListener) return;
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(), t = e.target as HTMLElement | null;
      if (k === "s") { e.preventDefault(); void sendRef.current(); return; }
      if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) return;   // while typing, the box undoes its own letters
      if (k === "z") { e.preventDefault(); if (e.shiftKey) keys.current.redo(); else keys.current.undo(); } else if (k === "y") { e.preventDefault(); keys.current.redo(); }
    };
    window.addEventListener("keydown", on, true); return () => window.removeEventListener("keydown", on, true);
  }, []);
  const sendRef = useRef(send); sendRef.current = send;
  useEffect(() => () => { if (timer.current) void sendRef.current(); }, []);
  if (!draft) return <Screen title={p.title}><Loading /></Screen>;
  const dirty = Object.keys(draft).length > 0, plain = new Set(p.fields.filter((f) => f.plain).map((f) => f.key));
  const publish = async () => {
    const d = now.current; if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setState("publishing");
    try {
      if (d.page) await p.onSave(d.page);
      if (d.top && Object.keys(d.top).length) await p.onTop(d.top);
      if (d.about !== undefined) await p.onAbout(d.about);
      // something typed while it was going up stays a draft
      if (now.current === d) { past.current = []; next.current = []; now.current = {}; setDraft({}); await sends.current; await api.pageDraftSave(p.kind, p.org.id, null); }
      toast("published", p.onSee ? { label: "see it", onPress: p.onSee } : undefined);
    } catch (e) { toast(friendlyError(e)); void send(); }
    setState("saved");
  };
  const values = { ...p.values, ...draft.top }, page = draft.page ?? p.page;
  return <Editor {...p} key={key} page={page} values={values} name={values.name ?? p.name} about={draft.about ?? p.about} seen={{ page, values }}
    onSave={async (x) => put({ page: x })} onAbout={async (t) => put({ about: t })}
    onTop={async (v) => { const live = Object.fromEntries(Object.entries(v).filter(([k]) => plain.has(k))), held = Object.fromEntries(Object.entries(v).filter(([k]) => !plain.has(k))); if (Object.keys(live).length) await p.onTop(live); if (Object.keys(held).length) put({ top: { ...now.current.top, ...held } }); }}
    undo={past.current.length ? undo : undefined} redo={next.current.length ? redo : undefined} rev={rev} settle={settle}
    dirty={dirty} state={state} onPublish={() => { void publish(); }} onKeep={() => { void send().then(() => toast(dirty ? "saved. publish when you want people to see it" : "nothing new to save")); }}
    onDrop={() => { past.current = [...past.current, now.current]; next.current = []; now.current = {}; setDraft({}); void send(); toast("back to what's live"); }} />;
}

/** Swiping from one of the page's own pages to the next. With nowhere to go that way the swipe is left to the screen it's on,
 *  which closes when it's dragged right. */
function useTurn(next: (() => void) | null, prev: (() => void) | null) {
  const x = useRef(new Animated.Value(0)).current, to = useRef({ next, prev }); to.current = { next, prev };
  const g = useRef({ x0: 0, y0: 0, dx: 0, t0: 0, on: false, off: false });
  const at = (e: GestureResponderEvent) => { const p = e.nativeEvent.touches?.[0] ?? e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent; return [p.pageX, p.pageY] as const; };
  // something in the page that scrolls sideways itself (photos, a strip) keeps its own swipes
  const sideways = (e: GestureResponderEvent) => { for (let n = (e.nativeEvent as unknown as { target?: HTMLElement }).target ?? null; n && n !== document.body; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; };
  const end = () => {
    const s = g.current; if (!s.on) return; s.on = false; freeScroll(); const fast = Math.abs(s.dx) / Math.max(1, Date.now() - s.t0) > 0.45, W = Dimensions.get("window").width, dir = s.dx < 0 ? -1 : 1, go = Math.abs(s.dx) > W * 0.28 || (fast && Math.abs(s.dx) > 30) ? (dir < 0 ? to.current.next : to.current.prev) : null;
    if (!go) { Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 5 }).start(); return; }
    swallowTap(); (document.activeElement as HTMLElement | null)?.blur?.();
    Animated.timing(x, { toValue: dir * W, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => { go(); document.querySelector("[data-canvas]")?.scrollTo?.({ top: 0 }); x.setValue(-dir * W); Animated.timing(x, { toValue: 0, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); });
  };
  const touch = {
    onTouchStart: (e: GestureResponderEvent) => { const [a, b] = at(e); g.current = { x0: a, y0: b, dx: 0, t0: Date.now(), on: false, off: (e.nativeEvent.touches?.length ?? 1) > 1 || sideways(e) }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const s = g.current; if (s.off) return; const [a, b] = at(e), dx = a - s.x0, dy = b - s.y0;
      if (!s.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { s.off = true; return; } if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.6) { return; } if (!(dx < 0 ? to.current.next : to.current.prev)) { s.off = true; return; } s.on = true; holdScroll(e); }
      e.stopPropagation(); s.dx = dx; x.setValue((dx < 0 ? to.current.next : to.current.prev) ? dx : 0);
    },
    onTouchEnd: end, onTouchCancel: end,
  };
  return { x, touch };
}

/** one button that flips the page between a phone and a computer. it shows the one you're looking at */
/** how you're looking at it, in one control: on a computer, on a phone, and as everyone else sees it */
function Views({ value, onChange, looking, onLook }: { value: "phone" | "computer"; onChange: (v: "phone" | "computer") => void; looking: boolean; onLook: () => void }) {
  const c = useColors(), one = (label: string, icon: IconName, on: boolean, go: () => void, word?: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} {...({ title: label.toLowerCase() } as object)} onPress={go} style={(st) => ({ height: 24, minWidth: 30, paddingHorizontal: word ? 9 : 0, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: on ? c.card : "transparent", opacity: !on && ((st as { hovered?: boolean }).hovered || st.pressed) ? 0.65 : 1, ...(on ? { shadowColor: "#2B1C10", shadowOpacity: 0.14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : null) })}>
      <Icon name={icon} size={15} color={on ? c.ink : c.muted2} />{word ? <T size={13} weight="bold" color={on ? c.ink : c.muted2}>{word}</T> : null}
    </Pressable>);
  return <View style={{ flexDirection: "row", alignItems: "center", height: 30, padding: 3, gap: 2, marginLeft: 10, borderRadius: rad.sm, backgroundColor: c.soft }}>{one("On a computer", "laptop", value === "computer", () => onChange("computer"))}{one("On a phone", "mobile", value === "phone", () => onChange("phone"))}<View style={{ width: 1, height: 14, marginHorizontal: 3, backgroundColor: c.grey1 }} />{one(looking ? "Keep editing" : "Preview", looking ? "edit" : "eye", looking, onLook, looking ? "edit" : "preview")}</View>;
}

function Editor({ kind, acts, face, title, above, org, page, onSave, events = [], top: topOf, banner: bannerOf, name, sub, avatar, fields, values, extra, onTop, onLogo, about, aboutPh, aboutMax, onAbout, onShare, onSee, seen: at0, dirty, state, onPublish, onKeep, onDrop, undo, redo, rev, settle }: EditorProps & { undo?: () => void; redo?: () => void; /** goes up each undo or redo */ rev: number; settle: { current: () => void }; seen: Seen; dirty: boolean; state: "saved" | "saving" | "publishing"; onPublish: () => void; onKeep: () => void; onDrop: () => void }) {
  const c = useColors();
  const toast = useToast();
  useTitle(`edit ${name || title}`);
  const wide = useWide();
  const [looking, setLooking] = useState(false), [device, setDevice] = useState<"phone" | "computer">("computer"), [more, setMore] = useState(false), [gear, setGear] = useState(false), [saidOpen, setSaidOpen] = useState(false), top = topOf(at0), banner = bannerOf(at0);
  const [area, setArea] = useState({ w: 0, h: 0 }), [seenTab, setSeenTab] = useState<string | null>(null);
  const [busy, setBusy] = useState(""), [mediaOpen, setMediaOpen] = useState(false);
  const [ask, setAsk] = useState(0), [left, setLeft] = useState<HTMLElement | null>(null), [foot, setFoot] = useState<HTMLElement | null>(null);
  // one save at a time, in order, so two quick changes can't undo each other. the big photo is kept apart from the
  // blocks: whichever saves, the other's newest goes with it
  const line = useRef<Promise<unknown>>(Promise.resolve()), latest = useRef(page), waiting = useRef(0);
  useEffect(() => { if (!waiting.current) latest.current = page; }, [page]);
  const inLine = <X,>(fn: () => Promise<X>): Promise<X> => { waiting.current++; const p = line.current.then(fn, fn); line.current = p.catch(() => {}); return p.finally(() => { waiting.current--; }); };
  const [pageOn, setPageOn] = useState<string | null>(null);
  const [shown, setShown] = useState(page);   // its look changes the moment you pick it, not when the save comes back
  useEffect(() => { if (!waiting.current) setShown(page); }, [page]);
  const savePage = (p: OrgPage) => { latest.current = p; setShown(p); const k = doing.k; return inLine(() => { doing.k = k; const r = onSave(p); doing.k = ""; return r; }); };
  const run = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const quiet = (fn: () => Promise<unknown>) => { inLine(fn).catch((e) => toast(friendlyError(e))); };
  const picture = (key: string, aspect: [number, number], bucket: "avatars" | "media", folder: string, use: (path: string) => Promise<unknown>) => run(key, async () => { const uri = await pickPhoto(aspect); if (uri) await use(await uploadImage(bucket, uri, folder)); });
  const at = (on: "name" | "line") => fields.find((f) => f.on === on);
  const onPhoto = { color: fx.creamWarm, paddingHorizontal: 8, paddingVertical: 5, marginHorizontal: -8, borderRadius: rad.sm } as const;
  const v0 = vibeOf(shown);
  const typed = (f: TopField, size: number, font: string, more?: object) => (
    <Words key={f.key} value={values[f.key] ?? ""} min={f.on === "name" ? 2 : 0} save={(t) => { const l = headLook(latest.current.style, f.on!); if (l.parts?.length) void savePage({ ...latest.current, style: withHead(latest.current.style, f.on!, { ...l, parts: moveParts(values[f.key] ?? "", t, l.parts) }) }); quiet(() => onTop({ [f.key]: t })); }}>
      {(v, set, done) => v0 && wide && Platform.OS === "web" ? <RichBox data={{ over: "1", fmt: f.on!, ...(f.on === "line" ? { hush: "1" } : {}) }} value={v} from={values[f.key] ?? ""} look={headLook(shown.style, f.on!)} oneLine max={f.max} onChange={set} onBlur={done} label={f.label} ph={f.on === "name" ? "name" : "one line"} style={[onPhoto, { fontSize: size, lineHeight: Math.round(size * 1.15), fontFamily: font, width: "calc(100% + 16px)" as `${number}%`, textTransform: (f.on === "name" ? headLook(shown.style, "name").upper ?? v0.letters.upper : headLook(shown.style, "line").upper) ? "uppercase" : "none" }, more] as never} /> : <TextInput {...({ dataSet: { grow: "1", over: "1", ...(v0 ? { fmt: f.on } : {}), ...(f.on === "line" ? { hush: "1" } : {}) } } as object)} multiline scrollEnabled={false} value={v} onChangeText={(t) => set(t.replace(/\n/g, " "))} onBlur={done} accessibilityLabel={f.label} placeholder={f.on === "name" ? "name" : "one line"} placeholderTextColor="rgba(255,250,240,0.7)" maxLength={f.max} maxFontSizeMultiplier={1.2} style={[onPhoto, { fontSize: size, lineHeight: Math.round(size * 1.15), fontFamily: font, width: "calc(100% + 16px)" as `${number}%`, textTransform: f.on === "name" && v0?.letters.upper ? "uppercase" : "none" }, more]} />}
    </Words>
  );
  const overPhoto = (label: string, key: string, go: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? "rgba(30,20,15,0.8)" : "rgba(30,20,15,0.58)" })}>
      {key === "banner" ? <Icon name="camera" size={14} color={fx.creamWarm} /> : null}<T size={13.5} weight="bold" color={fx.creamWarm}>{busy === key ? "saving…" : label}</T>
    </Pressable>
  );
  const n = at("name"), l = at("line"), v = vibeOf(shown), ink = paintOf(shown) ?? c, body = v?.letters.body ?? fonts.body;
  const firstPic = (shown.sections ?? []).find((b) => b.kind === "photos")?.items?.find((i) => i.img && !ownClip(i.img))?.img ?? faceOf(face);

  // a phone: the top row sits under the status bar, as high as it can. a header whose photo fills the top starts behind it;
  // anything else, and the page's other pages, leave it room
  const navs = navTabs(shown), onPage = Math.max(0, navs.findIndex((t) => t.id === (pageOn ?? navs[0].id)));
  const insets = useSafeAreaInsets(), barTop = Math.max(insets.top - 8, 8), behind = !!v && ["low", "middle", "corner", "long", "reel"].includes(v.spot), headRoom = behind ? 0 : barTop + (v ? 24 : 50);
  // a header with several pictures takes several at once: the first is the big one, the rest sit round it
  const many = v ? MANY[v.spot] : undefined, manyUp = !!many, bare = !!v && bareTop(v);
  const has = !!(shown.banner_path || (v && shown.cover_clip));
  // one button for photos and videos. a video plays over the photo, which stays as its still; a new photo takes the video's place
  const media = () => run("banner", async () => {
    const got = await pickMedia(many ?? 1), pics = got.filter((x) => !x.video), film = v ? got.find((x) => x.video) : undefined; if (!got.length) return;
    if (!pics.length && !film) { toast("this header takes a photo"); return; }
    const up: string[] = []; for (const a of pics) up.push(await uploadImage("media", a.uri, "org-banner"));
    const clip = film ? await uploadVideo(film.uri, "org-page", film.mime) : undefined;
    // the whole picture goes up, and then you move it behind the header's own shape. it can be moved again any time
    await savePage({ ...latest.current, cover_clip: clip, ...(up.length ? { banner_path: up[0], ...(manyUp ? { banners: up.slice(1) } : null) } : null) });
    if (up.length === 1 && !clip && !manyUp && wide) setTimeout(() => { void reframe(up[0]); }, 150);
  });
  const offMedia = () => run("banner", () => savePage(v && latest.current.cover_clip && latest.current.banner_path ? { ...latest.current, cover_clip: undefined } : { ...latest.current, cover_clip: undefined, banner_path: undefined, banners: undefined }));
  const mediaDo: [string, IconName, () => void][] = [["change it", "image", () => { void media(); }], ...(shown.banner_path && !manyUp && !(v && shown.cover_clip) ? [["move or zoom", "crop", () => { void reframe(); }] as [string, IconName, () => void]] : []), [v && shown.cover_clip && shown.banner_path ? "take the video off" : "take it off", "trash", () => { void offMedia(); }]];
  // on a computer these are on the top itself, once it's picked
  const shape = () => { const r = document.querySelector("[data-top]")?.firstElementChild?.getBoundingClientRect(); return r && r.height > 40 ? r.width / r.height : 16 / 9; };
  const reframe = async (path?: string) => { const img = path ?? latest.current.banner_path; if (!img || Platform.OS !== "web") return; const at = await framePhoto(publicUrl("media", withAt(img, null))!, shape(), atOf(img)); if (at) await savePage({ ...latest.current, banner_path: withAt(img, at) }); };
  const pics: HeadPic[] = bare ? [] : [[busy === "banner" ? "saving…" : has ? "edit media" : "add media", "image", () => { void media(); }, has ? mediaDo : undefined]];
  const tools = <Row gap={6} style={{ position: "absolute", top: behind ? barTop + 54 : v?.frame ? 24 : 12, right: v?.frame ? 24 : 12, left: 12, justifyContent: "flex-end", flexWrap: "wrap" }}>
    {bare ? null : overPhoto(has ? "edit media" : "add media", "banner", () => { if (has) setMediaOpen(true); else void media(); })}
    {v ? overPhoto("background", "fx", () => setAsk(ask + 1)) : null}
  </Row>;
  const gut = wide && device === "computer" ? Math.max(24, Math.round((Math.min(1180, area.w - 48) - 820) / 2)) : 18;
  const topEdit = v ? (
    <View style={{ marginHorizontal: wide ? -gut : -16, marginTop: wide ? -42 : -18 }}>
      <Cover page={shown} name={n ? values[n.key] || name : name} line={l ? values[l.key] : null} photo={firstPic} logo={face} height={wide ? 580 : 620} edit={{
        name: (px, look, color) => { const al = alignOf(look); return n ? typed(n, px, look.font, { color, textAlign: al, lineHeight: Math.round(px * look.letters.line), letterSpacing: (look.spot === "sleeve" ? 0.42 : look.letters.track) * px }) : <CoverName page={shown} name={name} px={px} align={al} />; },
        line: (color, al, px, script) => (l ? typed(l, px ?? 16, fontOf(v?.lineLook?.font)?.family ?? (script ? SCRIPT.display : fonts.bodyBold), { color, textAlign: al, ...(script ? { lineHeight: Math.round((px ?? 16) * SCRIPT.line) } : null) }) : null) }} />
      {wide ? null : tools}
    </View>
  ) : (
    <View style={{ height: wide ? 300 : 240, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end" }}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{banner}</View>
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.12)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.78)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      {wide ? null : <Row gap={6} style={{ position: "absolute", top: 10, right: 10 }}>
        {overPhoto(has ? "edit media" : "add media", "banner", () => { if (has) setMediaOpen(true); else void media(); })}
      </Row>}
      <View style={{ padding: 16, gap: 8 }}>
        <Row gap={14}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change the picture" onPress={() => picture("logo", [1, 1], "avatars", "orgs", (path) => inLine(() => onLogo(path)))}>
            {avatar}
            <View style={{ position: "absolute", right: -5, bottom: -5, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name={busy === "logo" ? "clock" : "camera"} size={12} color={c.bg} /></View>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {n ? typed(n, 24, fonts.display) : <T size={26} weight="display" asis lines={2} color={fx.creamWarm} style={{ lineHeight: 30 }}>{name}</T>}
            {sub ? <T size={14} weight="bold" asis lines={1} color={fx.creamWarm}>{sub}</T> : null}
          </View>
        </Row>
        {l ? <View style={{ paddingLeft: 8 }}>{typed(l, 16, fonts.bodyBold)}</View> : null}
      </View>
    </View>
  );
  const aboutEdit = (
    <Words value={about} save={(t) => quiet(() => onAbout(t))}>
      {(v, set, done) => <TextInput {...({ dataSet: { grow: "1" } } as object)} value={v} onChangeText={set} onBlur={done} multiline accessibilityLabel="About" placeholder="about" placeholderTextColor={ink.ph} maxLength={aboutMax} maxFontSizeMultiplier={1.3} style={{ borderRadius: rad.lg, padding: 16, backgroundColor: ink.card, color: ink.ink, fontSize: 16, lineHeight: 23, fontFamily: body, minHeight: v.trim() ? 78 : 54, textAlignVertical: "top" }} />}
    </Words>
  );
  const rest = fields.filter((f) => !f.on);
  const basics = (
    <View style={{ gap: 14 }}>
      {above}
      {extra}
      {v ? <Pressable accessibilityRole="button" accessibilityLabel="Change the picture" onPress={() => picture("logo", [1, 1], "avatars", "orgs", (path) => inLine(() => onLogo(path)))} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>{avatar}<T size={15} weight="bold" color={c.roseInk}>{busy === "logo" ? "saving…" : "change the small picture"}</T></Pressable> : null}
      {rest.length ? <View style={{ gap: 12 }}>{rest.map((f) => (
        <Words key={f.key} value={values[f.key] ?? ""} wait={!f.plain} save={(t) => quiet(() => onTop({ [f.key]: t }))}>
          {(v, set, done) => <Field label={f.label} value={v} onChangeText={set} onBlur={done} placeholder={f.ph} maxLength={f.max} autoCapitalize={f.plain ? "none" : undefined} autoCorrect={!f.plain} />}
        </Words>
      ))}</View> : null}
      {n ? null : <T size={12.5} color={c.muted2} asis>to change {name}'s name, message us from help.</T>}
    </View>
  );
  const settingsIn = <PageSettings page={shown} name={(n && values[n.key]) || name} line={(l && values[l.key]) || sub} photo={firstPic && !firstPic.startsWith("avatar:") ? shown.banner_path ?? firstPic : shown.banner_path} book={kind !== "org"} onSave={(p) => { void savePage({ ...latest.current, share: p.share, tell: p.tell }); }}>{basics}</PageSettings>;
  const settings = wide ? null : <Sheet open={gear} onClose={() => setGear(false)} title="page settings">{settingsIn}</Sheet>;
  const blocks = (
    <OrgPageBlocks org={org} page={page} events={events} editable {...(wide ? {} : { tab: pageOn ?? navTabs(shown)[0].id, onTab: setPageOn })} startEditing rev={rev} settle={settle} onSave={(p) => savePage({ ...p, banner_path: latest.current.banner_path })}
      builder={wide || Platform.OS === "web" ? { phone: !wide, pics: wide ? pics : undefined, gut: wide ? gut : 0, slim: device === "phone", acts, left, bar: null, settings: wide ? settingsIn : undefined, basics, ask, foot } : undefined}
      basics={basics}
      fixed={(editing) => editing ? <View {...({ dataSet: { top: "1" } } as object)} style={{ gap: 14 }}>{topEdit}{aboutEdit}</View> : <View style={{ gap: 14 }}>{top}{about.trim() ? <View style={{ borderRadius: rad.lg, padding: 16, backgroundColor: ink.card }}><T size={15.5} asis style={{ lineHeight: 23 }}>{about}</T></View> : null}</View>} />
  );
  const said = state === "saving" ? "saving…" : state === "publishing" ? "publishing…" : dirty ? "saved as a draft" : "live";
  // saved by itself; press it to see where things stand, and to throw the draft away
  const cloud = <View style={{ zIndex: 40 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={said} accessibilityState={{ expanded: saidOpen }} disabled={!dirty} onPress={() => setSaidOpen(!saidOpen)} style={(st) => ({ height: 30, paddingHorizontal: 8, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: dirty && (saidOpen || st.pressed || (st as { hovered?: boolean }).hovered) ? c.press : "transparent" })}><Icon name={state === "saved" ? "saved" : "saving"} size={16} color={c.muted2} /><T size={13} color={c.muted2}>{state === "saving" ? "saving" : state === "publishing" ? "publishing" : dirty ? "draft" : "live"}</T></Pressable>
    {saidOpen && dirty ? <><Pressable accessibilityLabel="Close" onPress={() => setSaidOpen(false)} style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" } as object} />
      <View style={{ position: "absolute", top: 42, right: 0, width: 236, padding: 14, gap: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, boxShadow: "0 8px 28px rgba(30,20,15,0.18)" } as object}>
        <T size={15} weight="bold">draft is auto saved</T>
        <Row gap={8}><Button small kind="soft" label="discard" style={{ flex: 1 }} onPress={() => { setSaidOpen(false); onDrop(); }} /><Button small label="publish" style={{ flex: 1 }} onPress={() => { setSaidOpen(false); onPublish(); }} /></Row>
      </View></> : null}
  </View>;
  const hb = (label: string, icon: IconName, go: () => void, on?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={(st) => ({ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? c.edge : (st as { hovered?: boolean }).hovered || st.pressed ? c.press : "transparent" })}><Icon name={icon} size={14} color={c.ink} /><T size={13} weight="bold">{label}</T></Pressable>;
  const go = <Pressable accessibilityRole="button" accessibilityState={{ disabled: !dirty }} disabled={!dirty || state === "publishing"} onPress={onPublish} style={({ pressed }) => ({ height: wide ? 30 : 36, paddingHorizontal: wide ? 13 : 14, marginLeft: wide ? 4 : 0, borderRadius: wide ? rad.sm : rad.md, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", backgroundColor: c.ink, opacity: !dirty ? 0.4 : pressed ? 0.85 : 1 })}>{wide ? <Icon name="globe" size={13} color={c.bg} /> : null}<T size={wide ? 13 : 14.5} weight="bold" color={c.bg}>{state === "publishing" ? "publishing…" : dirty ? "publish" : "published"}</T></Pressable>;
  // the page as people get it, on a phone or a computer. a computer's is drawn at its real size and shrunk to fit
  const seen = (on: "phone" | "computer") => {
    const pc = on === "computer", own = !wide, W = pc ? 1180 : own ? area.w : 390, k = pc ? Math.min(1, Math.max(0.3, (area.w - 48) / W)) : 1, H = own ? area.h : Math.max(420, area.h - 92) / k;   // `own`: on a phone the preview is the phone
    const nav = navTabs(shown), tab = nav.some((t) => t.id === seenTab) ? seenTab! : nav[0].id, go = (i?: { a: string; b?: string }) => (i && linkFor(i.b) ? { label: i.a, onPress: () => {} } : null);
    const inside = <><OrgPageBlocks org={org} page={shown} events={events} editable={false} tab={tab} onTab={setSeenTab} onSave={async () => {}} /></>;
    const words = about.trim() ? <T size={v ? 18 : 15.5} asis style={{ lineHeight: v ? 27 : 23 }}>{about}</T> : null;
    return (
      <PhoneFrame on={!own && !pc} paper={v ? paintOf(shown)?.bg ?? c.bg : c.bg} height={Math.min(844, Math.max(420, area.h - 60))}><View style={own || pc ? { width: W * k, height: H * k, borderRadius: own ? 0 : rad.md, overflow: "hidden", borderWidth: own ? 0 : 1, borderColor: c.div, boxSizing: "content-box", backgroundColor: c.bg } as object : { flex: 1, minHeight: 0 }}>
        <View style={own || pc ? { width: W, height: H, transform: [{ scale: k }], transformOrigin: "0 0" } as object : { flex: 1, minHeight: 0 }}>
          <PreviewWide.Provider value={pc}>
            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
              <VibePage page={shown} id={org.id} style={{ minHeight: H }}>{v
                ? <CoverPage page={shown} name={(n && values[n.key]) || name} line={l ? values[l.key] : null} photo={firstPic} logo={face} tall={H} button={go((shown.sections ?? []).find((b) => b.kind === "buttons")?.items?.find((i) => i.a.trim() && linkFor(i.b)))} nav={nav.map((t) => ({ id: t.id, title: t.title, on: t.id === tab, go: () => setSeenTab(t.id) }))}>{words}{inside}</CoverPage>
                : <View style={{ padding: 16, gap: 18, width: "100%", maxWidth: 760, alignSelf: "center" }}>{top}{words}{inside}</View>}</VibePage>
            </ScrollView>
          </PreviewWide.Provider>
        </View>
      </View></PhoneFrame>);
  };
  const onlyIcon = (label: string, icon: IconName, go?: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={!go} onPress={go} style={({ pressed }) => ({ width: 42, height: 44, alignItems: "center", justifyContent: "center", borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent", opacity: go ? 1 : 0.28 })}><Icon name={icon} size={20} color={c.ink} /></Pressable>;
  const floaty = { height: 44, alignItems: "center", justifyContent: "center", backgroundColor: isDark(c.bg) ? "rgba(40,36,34,0.72)" : "rgba(255,253,246,0.78)", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object) : null) } as const;
  const turn = useTurn(onPage < navs.length - 1 && !looking ? () => setPageOn(navs[onPage + 1].id) : null, onPage > 0 && !looking ? () => setPageOn(navs[onPage - 1].id) : null);
  // a phone, the way Canva's app is: the page on a plain canvas, one row of tools at the bottom that turns into the tools
  // for whatever you tap, and nothing floating over the page
  if (!wide && Platform.OS === "web") return (
    <Screen bleed still scroll={false} pad={false} width={0}>
      <View style={{ flex: 1, minHeight: 0 }}>
        {/* the page has the whole screen, and these float on it. they only have a back of their own, never a bar */}
        <View pointerEvents="box-none" style={{ position: "absolute", top: barTop, left: 10, right: 10, zIndex: 40, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={[floaty, { borderRadius: 22 }]}><BackArrow /></View>
          <View style={{ flex: 1 }} />
          <View style={[floaty, { flexDirection: "row", borderRadius: 22, paddingHorizontal: 3 }]}>{looking ? null : <>{onlyIcon("Undo", "undo", undo)}{onlyIcon("Redo", "redo", redo)}</>}{onlyIcon(looking ? "Keep editing" : "Preview", looking ? "edit" : "eye", () => setLooking(!looking))}{onlyIcon("More", "more", () => setMore(true))}</View>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !dirty }} disabled={!dirty || state === "publishing"} onPress={onPublish} style={({ pressed }) => ({ height: 44, paddingHorizontal: 17, borderRadius: 22, justifyContent: "center", backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 })}><T size={15} weight="bold" color={c.bg} style={{ opacity: dirty ? 1 : 0.55 }}>{state === "publishing" ? "publishing…" : dirty ? "publish" : "live"}</T></Pressable>
        </View>
        <View {...turn.touch} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, minHeight: 0, overflow: "hidden", backgroundColor: v ? paintOf(shown)?.bg ?? c.bg : c.bg }}>
          {looking && area.w ? seen("phone") : null}
          <ScrollView {...({ dataSet: { canvas: "1", clear: String(barTop + 54) } } as object)} showsVerticalScrollIndicator={false} style={{ flex: 1, ...(looking ? { display: "none" as const } : null) }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled"><Animated.View style={{ flexGrow: 1, transform: [{ translateX: turn.x }] }}>
            <VibePage page={shown} id={org.id} style={{ width: "100%", ...(v ? null : { backgroundColor: c.bg }), flexGrow: 1, paddingHorizontal: 16, paddingTop: headRoom, paddingBottom: 90, overflow: "hidden" }}>{blocks}</VibePage></Animated.View>
          </ScrollView>
          <View pointerEvents="box-none" style={{ position: "absolute", bottom: 10, left: 10, right: 10, alignItems: "center", zIndex: 20 }}><View ref={setFoot as never} style={looking ? { display: "none" } : { maxWidth: "100%" }} /></View>
        </View>
        <View ref={setLeft as never} style={{ flexGrow: 0, flexShrink: 0, paddingBottom: "env(safe-area-inset-bottom)" as unknown as number, backgroundColor: c.bg, ...(looking ? { display: "none" as const } : null) }} />
      </View>
      {settings}
      <Sheet open={mediaOpen} onClose={() => setMediaOpen(false)} title="media"><ActionList items={mediaDo.map(([label, icon, go]) => ({ label, icon, danger: icon === "trash", onPress: () => { setMediaOpen(false); go(); } }))} /></Sheet>
      <Sheet open={more} onClose={() => setMore(false)} title={title} sub={dirty ? "draft is auto saved" : "live"}>
        <ActionList items={[{ label: "page settings", icon: "gear" as const, onPress: () => { setMore(false); setGear(true); } }, ...(onShare ? [{ label: "share its link", icon: "share" as const, onPress: () => { setMore(false); onShare(); } }] : []), ...(dirty ? [{ label: "throw this draft away", icon: "trash" as const, danger: true, onPress: () => { setMore(false); Alert.alert("throw this draft away?", "the page goes back to what's live now", [{ text: "keep it", style: "cancel" }, { text: "throw it away", style: "destructive", onPress: onDrop }]); } }] : [])]} />
      </Sheet>
    </Screen>
  );
  if (!wide) return <Screen titleNode={<View style={{ flex: 1, minWidth: 0 }}><T size={19} weight="display" asis lines={1}>{title}</T><T size={12} color={c.muted2}>{said}</T></View>} right={<Row gap={6} style={{ paddingRight: 8 }}>{undo || redo ? ([["Undo", "undo", undo], ["Redo", "redo", redo]] as [string, IconName, (() => void) | undefined][]).map(([label, icon, go]) => <Pressable key={label} accessibilityLabel={label} disabled={!go} onPress={go} style={{ width: 32, height: 36, alignItems: "center", justifyContent: "center", opacity: go ? 1 : 0.3 }}><Icon name={icon} size={18} color={c.ink} /></Pressable>) : null}{onShare ? <Pressable accessibilityLabel="Share its link" hitSlop={6} onPress={onShare} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="share" size={18} color={c.ink} /></Pressable> : null}{go}</Row>}>{blocks}</Screen>;
  // a computer, like Canva: tools down the left with what they open beside them, and the page with all the rest of the room
  const col = { flexGrow: 0, flexShrink: 0 } as const;
  return (
    <Screen full scroll={false} pad={false} width={0}>
      {/* one thin bar: the way out over the tools, whose page it is and that it's saved, then what you can do with it */}
      <View style={{ height: 46, flexDirection: "row", alignItems: "center", backgroundColor: c.card, zIndex: 30, paddingRight: 12 }}>
        <View style={{ width: 54, alignItems: "center" }}><BackArrow /></View>
        <T size={15.5} weight="display" asis lines={1} style={{ flexShrink: 1, maxWidth: 260 }}>{title}</T>
        <View ref={setFoot as never} style={{ display: looking ? "none" : "flex" }} />
        <Views value={device} onChange={setDevice} looking={looking} onLook={() => setLooking(!looking)} />
        <View style={{ flex: 1 }} />
        <Row gap={6}>
          {cloud}
          {looking ? null : <Row gap={0} style={{ marginRight: 4 }}>{([["Undo", "undo", undo], ["Redo", "redo", redo]] as [string, IconName, (() => void) | undefined][]).map(([label, icon, go]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !go }} disabled={!go} onPress={go} style={(st) => ({ width: 30, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", opacity: go ? 1 : 0.3, backgroundColor: (st as { hovered?: boolean }).hovered && go ? c.press : "transparent" })}><Icon name={icon} size={15} color={c.ink} /></Pressable>)}</Row>}{onShare ? hb("share", "share", onShare) : null}{go}
        </Row>
      </View>
      <View style={{ flex: 1, flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div }}>
        <Shade depth="panel"><View ref={setLeft as never} style={[col, { width: 330, minHeight: 0, backgroundColor: isDark(c.bg) ? shaded(c, "panel").bg : "#FAFAF9" }]} /></Shade>
        <View onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, minWidth: 0, backgroundColor: isDark(c.bg) ? "#1B1B1C" : "#ECECEB" }}>
        {looking ? <View style={{ flex: 1, alignItems: "center", paddingTop: 20 }}>{area.w ? seen(device) : null}</View> : null}
        {/* kept as it was while you look, so you come back to the block you were on */}
        <View style={{ flex: 1, minHeight: 0, ...(looking ? { display: "none" as const } : null) }}><PhoneFrame on={device === "phone"} paper={v ? paintOf(shown)?.bg ?? c.bg : c.bg} height={Math.min(844, Math.max(420, area.h - 40))}>
        <ScrollView {...({ dataSet: { canvas: "1" } } as object)} showsVerticalScrollIndicator={false} style={[{ flex: 1 }, looking ? { display: "none" } : null]} contentContainerStyle={device === "phone" ? { flexGrow: 1 } : { padding: 24, paddingBottom: 80, alignItems: "center" }} keyboardShouldPersistTaps="handled">
          <VibePage page={shown} id={org.id} style={{ width: "100%", maxWidth: device === "phone" ? undefined : 1180, ...(v ? null : { backgroundColor: c.bg }), borderRadius: device === "phone" ? 0 : rad.lg, padding: 24, paddingHorizontal: gut, minHeight: 600, ...(device === "phone" ? { flexGrow: 1 } : null) }}>{blocks}</VibePage>
        </ScrollView>
        </PhoneFrame></View>
        </View>
      </View>
      {settings}
    </Screen>
  );
}
