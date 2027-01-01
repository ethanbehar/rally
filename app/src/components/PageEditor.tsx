// The full-screen page editor: a club's page (its officers, or the rally team before anyone claims it) and a booking
// page. You change things right where they are: the top and the about are typed on, a block opens in place on a phone, and
// on a computer it's laid out like a website builder. Each change saves as it's made.
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { VibePage } from "@/components/Vibe";
import { alignOf, Cover, CoverName, CoverPage } from "@/components/Cover";
import { paintOf, vibeOf } from "@/lib/vibes";
import { Field, Row, Screen, T, useToast, Segmented } from "@/components/ui";
import type { OrgPage } from "@/lib/api";
import { pickPhoto } from "@/lib/pickPhoto";
import { pickMedia } from "@/lib/pickMedia";
import { ownClip, linkFor, navTabs } from "@/lib/orgBlocks";
import { friendlyError, uploadImage, uploadVideo } from "@/lib/supabase";
import { fonts, fx, rad, useColors } from "@/lib/theme";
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
  const go = () => { if (t.current) clearTimeout(t.current); if (cur.current === sent.current || cur.current.trim().length < min) return; sent.current = cur.current; saveRef.current(cur.current.trim()); };
  const goRef = useRef(go); goRef.current = go;
  useEffect(() => () => goRef.current(), []);
  return <>{children(v, (x) => { cur.current = x; setV(x); if (t.current) clearTimeout(t.current); if (wait) t.current = setTimeout(() => goRef.current(), 1000); }, go)}</>;
}

export function PageEditor({ title, right, above, org, page, onSave, events = [], top, banner, name, sub, avatar, fields, values, extra, onTop, onLogo, about, aboutPh, aboutMax, onAbout }: {
  title: string; right?: ReactNode; /** settings that aren't on the page (its link, taking bookings) */ above?: ReactNode;
  org: { id: string; name: string }; page: OrgPage; onSave: (p: OrgPage) => Promise<void>; events?: { id: string; title: string; starts_at: string }[];
  /** the top as visitors see it, and its picture on its own */ top: ReactNode; banner: ReactNode; name: string; sub?: string; avatar: ReactNode; fields: TopField[]; values: Record<string, string>; /** what kind it is */ extra?: ReactNode;
  /** one thing changed at the top */ onTop: (v: Record<string, string>) => Promise<unknown>; onLogo: (path: string) => Promise<unknown>;
  about: string; aboutPh: string; aboutMax: number; onAbout: (t: string) => Promise<unknown>;
}) {
  const c = useColors();
  const toast = useToast();
  const wide = useWide();
  const [mode, setMode] = useState<"edit" | "phone" | "computer">("edit"), [area, setArea] = useState({ w: 0, h: 0 }), [seenTab, setSeenTab] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [left, setLeft] = useState<HTMLElement | null>(null), [side, setSide] = useState<HTMLElement | null>(null);
  // one save at a time, in order, so two quick changes can't undo each other. the big photo is kept apart from the
  // blocks: whichever saves, the other's newest goes with it
  const line = useRef<Promise<unknown>>(Promise.resolve()), latest = useRef(page), waiting = useRef(0);
  useEffect(() => { if (!waiting.current) latest.current = page; }, [page]);
  const inLine = <X,>(fn: () => Promise<X>): Promise<X> => { waiting.current++; const p = line.current.then(fn, fn); line.current = p.catch(() => {}); return p.finally(() => { waiting.current--; }); };
  const [shown, setShown] = useState(page);   // its look changes the moment you pick it, not when the save comes back
  useEffect(() => { if (!waiting.current) setShown(page); }, [page]);
  const savePage = (p: OrgPage) => { latest.current = p; setShown(p); return inLine(() => onSave(p)); };
  const run = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const quiet = (fn: () => Promise<unknown>) => { inLine(fn).catch((e) => toast(friendlyError(e))); };
  const picture = (key: string, aspect: [number, number], bucket: "avatars" | "media", folder: string, use: (path: string) => Promise<unknown>) => run(key, async () => { const uri = await pickPhoto(aspect); if (uri) await use(await uploadImage(bucket, uri, folder)); });
  const at = (on: "name" | "line") => fields.find((f) => f.on === on);
  const onPhoto = { color: fx.creamWarm, paddingHorizontal: 8, paddingVertical: 5, marginHorizontal: -8, borderRadius: rad.sm, backgroundColor: "rgba(255,250,240,0.16)" } as const;
  const v0 = vibeOf(shown);
  const typed = (f: TopField, size: number, font: string, more?: object) => (
    <Words key={f.key} value={values[f.key] ?? ""} min={f.on === "name" ? 2 : 0} save={(t) => quiet(() => onTop({ [f.key]: t }))}>
      {(v, set, done) => <TextInput {...({ dataSet: { grow: "1" } } as object)} multiline scrollEnabled={false} value={v} onChangeText={(t) => set(t.replace(/\n/g, " "))} onBlur={done} accessibilityLabel={f.label} placeholder={f.label} placeholderTextColor="rgba(255,250,240,0.7)" maxLength={f.max} maxFontSizeMultiplier={1.2} style={[onPhoto, { fontSize: size, lineHeight: Math.round(size * 1.15), fontFamily: font, width: "100%", textTransform: f.on === "name" && v0?.letters.upper ? "uppercase" : "none" }, more]} />}
    </Words>
  );
  const overPhoto = (label: string, key: string, go: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? "rgba(30,20,15,0.8)" : "rgba(30,20,15,0.58)" })}>
      {key === "banner" ? <Icon name="camera" size={14} color={fx.creamWarm} /> : null}<T size={13.5} weight="bold" color={fx.creamWarm}>{busy === key ? "saving…" : label}</T>
    </Pressable>
  );
  const n = at("name"), l = at("line"), v = vibeOf(shown), ink = paintOf(shown) ?? c, body = v?.letters.body ?? fonts.body;
  const firstPic = (shown.sections ?? []).find((b) => b.kind === "photos")?.items?.find((i) => i.img && !ownClip(i.img))?.img;
  const clip = () => run("clip", async () => { const [a] = (await pickMedia(1)).filter((x) => x.video); if (!a) { toast("pick a video"); return; } await savePage({ ...latest.current, cover_clip: await uploadVideo(a.uri, "org-page", a.mime) }); });
  const tools = <Row gap={6} style={{ position: "absolute", top: v?.frame ? 24 : 12, right: v?.frame ? 24 : 12, left: 12, justifyContent: "flex-end", flexWrap: "wrap" }}>
    {overPhoto(shown.banner_path ? "change photo" : "add a photo", "banner", () => picture("banner", wide ? [16, 9] : [4, 5], "media", "org-banner", (path) => savePage({ ...latest.current, banner_path: path })))}
    {v ? overPhoto(shown.cover_clip ? "take the video off" : "add a video", "clip", () => { if (shown.cover_clip) void run("clip", () => savePage({ ...latest.current, cover_clip: undefined })); else void clip(); }) : null}
  </Row>;
  const topEdit = v ? (
    <View style={{ marginHorizontal: wide ? -24 : -16, marginTop: wide ? -24 : -18 }}>
      <Cover page={shown} name={n ? values[n.key] || name : name} line={l ? values[l.key] : null} photo={firstPic} height={wide ? 580 : 620} edit={{
        name: (px, look, color) => { const al = alignOf(look); return n ? typed(n, px, look.font, { color, textAlign: al, lineHeight: Math.round(px * look.letters.line), letterSpacing: (look.spot === "sleeve" ? 0.42 : look.letters.track) * px }) : <CoverName page={shown} name={name} px={px} align={al} />; },
        line: (color, al) => (l ? typed(l, 16, fonts.bodyBold, { color, textAlign: al }) : null) }} />
      {tools}
    </View>
  ) : (
    <View style={{ height: wide ? 300 : 240, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end" }}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{banner}</View>
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.12)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.78)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <Row gap={6} style={{ position: "absolute", top: 10, right: 10 }}>
        {overPhoto(page.banner_path ? "change photo" : "add a photo", "banner", () => picture("banner", [16, 9], "media", "org-banner", (path) => savePage({ ...latest.current, banner_path: path })))}
        {page.banner_path ? overPhoto("remove", "nobanner", () => run("nobanner", () => savePage({ ...latest.current, banner_path: undefined }))) : null}
      </Row>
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
      {(v, set, done) => <TextInput {...({ dataSet: { grow: "1" } } as object)} value={v} onChangeText={set} onBlur={done} multiline accessibilityLabel="About" placeholder={aboutPh} placeholderTextColor={ink.ph} maxLength={aboutMax} maxFontSizeMultiplier={1.3} style={{ borderRadius: rad.lg, padding: 16, backgroundColor: ink.card, color: ink.ink, fontSize: 16, lineHeight: 23, fontFamily: body, minHeight: 78, textAlignVertical: "top" }} />}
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
  const blocks = (
    <OrgPageBlocks org={org} page={page} events={events} editable startEditing onSave={(p) => savePage({ ...p, banner_path: latest.current.banner_path })}
      builder={wide ? { left, right: side, basics: <View style={{ gap: 14 }}><T size={19} weight="display">this page</T>{basics}</View> } : undefined}
      basics={basics}
      fixed={(editing) => editing ? <View style={{ gap: 14 }}>{topEdit}{aboutEdit}</View> : <View style={{ gap: 14 }}>{top}{about.trim() ? <View style={{ borderRadius: rad.lg, padding: 16, backgroundColor: ink.card }}><T size={15.5} asis style={{ lineHeight: 23 }}>{about}</T></View> : null}</View>} />
  );
  if (!wide) return <Screen title={title} right={right}>{blocks}</Screen>;
  // the page as people get it, on a phone or a computer. a computer's is drawn at its real size and shrunk to fit
  const seen = (on: "phone" | "computer") => {
    const pc = on === "computer", W = pc ? 1180 : 390, k = pc ? Math.min(1, Math.max(0.3, (area.w - 48) / W)) : 1, H = Math.max(420, area.h - 84) / k;
    const nav = navTabs(shown), tab = nav.some((t) => t.id === seenTab) ? seenTab! : nav[0].id, go = (i?: { a: string; b?: string }) => (i && linkFor(i.b) ? { label: i.a, onPress: () => {} } : null);
    const inside = <><OrgPageBlocks org={org} page={shown} events={events} editable={false} tab={tab} onTab={setSeenTab} onSave={async () => {}} /></>;
    const words = about.trim() ? <T size={v ? 18 : 15.5} asis style={{ lineHeight: v ? 27 : 23 }}>{about}</T> : null;
    return (
      <View style={{ width: W * k, height: H * k, borderRadius: pc ? rad.md : 30, overflow: "hidden", borderWidth: pc ? 1 : 6, borderColor: pc ? c.div : "#2B211B", boxSizing: "content-box", backgroundColor: c.bg } as object}>
        <View style={{ width: W, height: H, transform: [{ scale: k }], transformOrigin: "0 0" } as object}>
          <PreviewWide.Provider value={pc}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <VibePage page={shown} id={org.id} style={{ minHeight: H }}>{v
                ? <CoverPage page={shown} name={(n && values[n.key]) || name} line={l ? values[l.key] : null} photo={firstPic} tall={H} button={go((shown.sections ?? []).find((b) => b.kind === "buttons")?.items?.find((i) => i.a.trim() && linkFor(i.b)))} nav={nav.map((t) => ({ id: t.id, title: t.title, on: t.id === tab, go: () => setSeenTab(t.id) }))}>{words}{inside}</CoverPage>
                : <View style={{ padding: 16, gap: 18, width: "100%", maxWidth: 760, alignSelf: "center" }}>{top}{words}{inside}</View>}</VibePage>
            </ScrollView>
          </PreviewWide.Provider>
        </View>
      </View>);
  };
  // a computer: blocks to add on the left, the page in the middle, what you picked on the right
  const col = { flexGrow: 0, flexShrink: 0 } as const, slot = (set: (e: HTMLElement | null) => void) => <View ref={set as never} />;
  return (
    <Screen title={title} right={right} scroll={false} pad={false} width={0}>
      <View style={{ flex: 1, flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div }}>
        <ScrollView style={[col, { width: 268, borderRightWidth: 1, borderRightColor: c.div }]} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>{slot(setLeft)}</ScrollView>
        <View onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, minWidth: 0, backgroundColor: c.soft }}>
        <View style={{ alignItems: "center", paddingTop: 12 }}><View style={{ width: 300 }}><Segmented look="tabs" options={[["edit", "edit"], ["phone", "phone"], ["computer", "computer"]]} value={mode} onChange={setMode} /></View></View>
        {mode === "edit" ? null : <View style={{ flex: 1, alignItems: "center", paddingTop: 12 }}>{area.w ? seen(mode) : null}</View>}
        {/* kept as it was while you look, so you come back to the block you were on */}
        <ScrollView style={{ flex: 1, ...(mode === "edit" ? null : { display: "none" as const }) }} contentContainerStyle={{ padding: 24, paddingTop: 14, paddingBottom: 120, alignItems: "center" }} keyboardShouldPersistTaps="handled">
          <VibePage page={shown} id={org.id} style={{ width: "100%", maxWidth: 720, ...(v ? null : { backgroundColor: c.bg }), borderRadius: rad.lg, padding: 24, minHeight: 600 }}>{blocks}</VibePage>
        </ScrollView>
        </View>
        <ScrollView style={[col, { width: 336, borderLeftWidth: 1, borderLeftColor: c.div }]} contentContainerStyle={{ padding: 18, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">{slot(setSide)}</ScrollView>
      </View>
    </Screen>
  );
}
