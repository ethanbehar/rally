import { DockFrame } from "../chat/[id]";
import { useGutter } from "@/lib/wide";
import { Tag } from "@/components/Tag";
import { pol, polished } from "@/lib/frost";
// An org's board, as in the prototype: officers post announcements (with a poll if they like), events, save the
// dates and recaps; everyone reacts and votes. Opens over social like a chat, from a channel's "N new" or the
// board line in the org.
import { markBoardSeen } from "@/lib/boardSeen";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { usePeek } from "@/lib/peek";
import { useEffect, useState } from "react";
import { Animated, Dimensions, Easing, FlatList, Linking, Platform, Pressable, Share, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSideSwipe } from "@/components/gestures";
import { Overlay } from "@/components/Overlay";
import { HoldSheet, type HoldItem } from "@/components/HoldSheet";
import { FlagSheet, type FlagTarget } from "@/components/FlagSheet";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Sheet, T, Toggle, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { addPhotosTo } from "@/lib/addPhotos";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

const EMOJI = ["👍", "❤️", "😂", "🔥", "🎉", "😮", "👀", "🙌"];
type Kind = "announcement" | "save_date";

const Bare = ({ children }: { children: import("react").ReactNode; onClose?: () => void }) => <View style={{ flex: 1 }}>{children}</View>;

export default function Board() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const gutterW = useGutter();
  // drawn inside the social tab's swipe preview it takes its org from there and skips its own frame, like a chat does
  const peek = usePeek();
  const docked = !!peek?.docked;   // beside the channel list on a computer
  const routeParams = useLocalSearchParams<{ id: string; post?: string; via?: string }>();
  const { id, post: focus, via } = (peek?.params ?? routeParams) as typeof routeParams;
  const me = useMe();
  const org = useOrg(id);
  const q = useQuery({ queryKey: ["boardPosts", id], queryFn: () => api.boardPosts(id), enabled: !!id });
  const o = org.data?.org;
  const members = ((org.data?.members ?? []) as any[]);
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const roleOf = (uid?: string) => { const m = members.find((x) => x.user?.id === uid); return m ? (m.title || (m.role === "member" ? "member" : m.role === "owner" ? "owner" : "officer")).toLowerCase() : null; };
  // the board counts as seen once you've opened it (the channel's "N new" goes away)
  useEffect(() => { if (id && (!peek || docked)) markBoardSeen(id); }, [id, !!peek, docked]);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/social"));
  // swipe left again: on to campus, the same as from a chat; right goes back to the org's channels
  const side = useSideSwipe(() => { router.dismissAll?.(); router.navigate("/campus"); }, close, false, undefined, true);
  useEffect(() => { if (via === "swipe") return; side.x.setValue(Dimensions.get("window").width); Animated.timing(side.x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const [step, setStep] = useState<null | "pick" | Kind | "recap">(null);
  const [react, setReact] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["boardPosts", id] });
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); refresh(); } catch (e) { toast(friendlyError(e)); } };

  const posts = q.data ?? [];
  const Wrap = docked ? DockFrame : peek ? Bare : Overlay;
  return (
    <Wrap onClose={close}>
      <Animated.View {...(peek ? {} : side.handlers)} style={{ flex: 1, paddingTop: insets.top, paddingHorizontal: peek ? 0 : gutterW, backgroundColor: c.bg, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, transform: peek ? undefined : [{ translateX: side.x }] }}>
        {/* the header, like a channel's: the org, "board", and posting for officers */}
        <Row gap={8} style={{ paddingLeft: 2, paddingRight: 12, height: 60, borderBottomWidth: 1, borderBottomColor: c.div }}>
          {docked ? <View style={{ width: 6 }} /> : <Pressable accessibilityLabel="Back" onPress={close} hitSlop={6} style={({ pressed }) => ({ height: 44, paddingHorizontal: 8, justifyContent: "center", borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}><Icon name="back" size={21} color={c.ink} stroke={2.2} /></Pressable>}
          {o ? <Avatar name={o.name} path={o.logo_path} id={o.id} size={38} square bg={o.color} /> : null}
          {/* the name opens the board's menu, the same sheet as holding it in the channel list */}
          <Pressable onPress={() => o && setMenu(true)} style={({ pressed }) => ({ flex: 1, minWidth: 0, borderRadius: rad.sm, paddingHorizontal: 4, marginHorizontal: -4, backgroundColor: pressed ? c.press : "transparent" })}>
            <Row gap={5}><Icon name="save" size={15} color={c.muted} /><T size={18} weight="black">board</T><Icon name="chevron" size={12} color={c.muted2} stroke={2.6} /></Row>
            <T size={12.5} color={c.muted2} asis lines={1}>{o?.name ?? ""}</T>
          </Pressable>
          {officer ? (
            <Pressable accessibilityRole="button" onPress={() => setStep(step ? null : "pick")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 13, borderRadius: rad.sm, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
              <Icon name={step ? "close" : "plus"} size={14} color={c.ink} stroke={2.4} /><T size={13} weight="bold">{step ? "close" : "post"}</T>
            </Pressable>
          ) : null}
        </Row>
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 60 + insets.bottom }}
          ListHeaderComponent={step ? <Composer orgId={id} step={step} setStep={setStep} done={() => { setStep(null); refresh(); }} /> : undefined}
          ListEmptyComponent={q.isLoading ? <Loading /> : <Empty title="nothing on the board yet" sub={officer ? "tap post to share news, a poll or a save the date" : "announcements from the officers show up here"} />}
          renderItem={({ item: p }) => <PostCard orgId={String(routeParams.id)} p={p} myId={me.data?.id ?? ""} role={roleOf(p.author?.id)} focus={p.id === focus} onReact={() => setReact(p.id)} act={act} />}
        />
        {o ? <HoldSheet open={menu} onClose={() => setMenu(false)} title="board" sub={`${o.name} · ${officer ? "you can post here" : "officers post here"}`} pic={<Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square bg={o.color} />} groups={[
          [...(officer ? [{ label: "post something", icon: "plus", onPress: () => setStep("pick") } as HoldItem] : []), { label: "open the org", icon: "open", onPress: () => router.push(`/org/${o.id}`) }],
          [{ label: "mark as read", icon: "eye", onPress: () => { void markBoardSeen(o.id); } }, { label: "copy link", icon: "link", onPress: async () => { const url = `https://${process.env.EXPO_PUBLIC_DOMAIN}/board/${o.id}`; try { if (Platform.OS === "web") { await navigator.clipboard.writeText(url); toast("link copied"); } else await Share.share({ message: url }); } catch { toast("couldn't copy the link"); } } }],
        ]} /> : null}
        <Sheet open={!!react} onClose={() => setReact(null)} title="react">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
            {EMOJI.map((e) => (
              <Pressable key={e} accessibilityLabel={`React ${e}`} onPress={() => { const p = react!; setReact(null); void act(() => api.reactPost(p, e)); }} style={({ pressed }) => ({ width: 58, height: 58, borderRadius: 29, backgroundColor: c.card, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
                <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 28 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
        </Sheet>
      </Animated.View>
    </Wrap>
  );
}

const TAG: Record<string, [string, "pink" | "blue" | "butter" | "lav"]> = { poll: ["poll", "blue"], announcement: ["announcement", "pink"], save_date: ["save the date", "butter"], recap: ["recap", "lav"] };

function PostCard({ p, orgId, myId, role, focus, onReact, act }: { p: api.BoardPost; orgId: string; myId: string; role: string | null; focus: boolean; onReact: () => void; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const kind = p.kind === "recap" ? "recap" : p.meta?.type === "save_date" ? "save_date" : p.poll_options?.length ? "poll" : "announcement";
  const [tag, tint] = TAG[kind];
  const votes = p.votes ?? [];
  const myVote = votes.find((v) => v.user_id === myId)?.option_idx;
  const counts = new Map<string, { n: number; mine: boolean }>();
  (p.reactions ?? []).forEach((r) => { const x = counts.get(r.emoji) ?? { n: 0, mine: false }; counts.set(r.emoji, { n: x.n + 1, mine: x.mine || r.user_id === myId }); });
  const long = (p.body ?? "").length > 180;
  const [flag, setFlag] = useState<FlagTarget>(null);
  const date = p.meta?.date ? new Date(p.meta.date) : null;
  return (
    // a board post reads like a message in a channel (Dec 22): a face, a name line, then what they said, with a
    // hairline between posts. the cards made the board feel blocky
    <View style={{ flexDirection: "row", gap: 10, paddingVertical: 14, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: c.div, ...(focus ? { backgroundColor: c.soft, borderRadius: rad.md } : null) }}>
      <Avatar name={p.author?.full_name ?? "officer"} path={p.author?.avatar_path} id={p.author?.id} size={36} />
      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
      <Row gap={6}>
        <T size={15} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{p.author ? shortName(p.author.full_name) : "an officer"}</T>
        <T size={12.5} color={c.muted2} lines={1}>{role ?? "officer"} · {ago(p.created_at)}{p.audience === "members" ? " · members" : p.audience === "officers" ? " · e-board" : ""}</T>
        <View style={{ flex: 1 }} />
        <T size={12} weight="black" color={c[(tint + "Ink") as "pinkInk"] ?? c.ink}>{tag}</T>
        {p.author?.id && p.author.id !== myId ? <Pressable accessibilityLabel="Report or block" hitSlop={10} onPress={() => setFlag({ type: "post", id: p.id, userId: p.author!.id, name: p.author!.full_name })}><Icon name="more" size={17} color={c.muted2} /></Pressable> : null}
      </Row>
      <FlagSheet target={flag} onClose={() => setFlag(null)} />
      {p.title ? <T size={17} weight="display" asis style={{ lineHeight: 22 }}>{p.title}</T> : null}
      {date ? (
        <Row gap={10}>
          <View style={{ width: 48, height: 52, borderRadius: rad.md, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}>
            <T size={11} weight="black" color={c.butterInk}>{date.toLocaleString("en", { month: "short" }).toLowerCase()}</T>
            <T size={19} weight="display" color={c.butterInk}>{date.getDate()}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="bold">{date.toLocaleDateString("en", { weekday: "long" }).toLowerCase()}</T>
            {p.meta?.where ? <T size={13.5} color={c.muted2} asis>{p.meta.where}</T> : <T size={13} color={c.muted2}>details coming</T>}
          </View>
        </Row>
      ) : null}
      {p.body ? (
        <View style={{ gap: 4 }}>
          <T size={15} asis lines={long && !open ? 3 : undefined} style={{ lineHeight: 21 }}>{p.body}</T>
          {long ? <T size={14} weight="bold" color={c.tanInk} onPress={() => setOpen(!open)}>{open ? "show less" : "read more"}</T> : null}
        </View>
      ) : null}
      {/* an announcement can carry one button that takes you straight to the thing it is about (Dec 21) */}
      {p.meta?.button === "dues" ? <Button icon="dollar" label={p.meta.button_label || "pay your dues"} onPress={() => router.push(`/org/dues/${orgId}` as never)} style={{ alignSelf: "flex-start" }} />
        : p.meta?.button === "org" ? <Button kind="soft" icon="open" label={p.meta.button_label || "open the org's page"} onPress={() => router.push(`/org/${orgId}` as never)} style={{ alignSelf: "flex-start" }} />
        : p.meta?.button === "link" && /^https:\/\//i.test(p.meta.url ?? "") ? <Button kind="soft" icon="link" label={p.meta.button_label || "open the link"} onPress={() => { void Linking.openURL(p.meta.url!); }} style={{ alignSelf: "flex-start" }} />
        : null}
      {p.image_paths?.length ? (
        <Pressable onPress={() => p.event_id && router.push(`/recap/${p.event_id}`)} style={{ flexDirection: "row", gap: 4, height: 150, borderRadius: rad.md, overflow: "hidden" }}>
          {p.image_paths.slice(0, 3).map((img, i) => (
            <View key={img} style={{ flex: i === 0 ? 2 : 1 }}>
              <Image source={{ uri: publicUrl("media", img)! }} style={{ flex: 1, ...pol(c, c.soft)}} contentFit="cover" />
              {i === 2 && p.image_paths.length > 3 ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.45)", alignItems: "center", justifyContent: "center" }}><T size={18} weight="display" color={fx.cream}>+{p.image_paths.length - 3}</T></View> : null}
            </View>
          ))}
        </Pressable>
      ) : null}
      {p.poll_options?.length ? (
        <View style={{ gap: 8 }}>
          {p.poll_options.map((opt, i) => {
            const n = votes.filter((v) => v.option_idx === i).length;
            const picked = myVote === i;
            const show = myVote !== undefined;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Vote for ${opt}`} onPress={() => act(() => api.votePostPoll(p.id, i))} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, ...pol(c, c.soft), overflow: "hidden", justifyContent: "center", borderWidth: 1.5, borderColor: picked ? c.ink : "transparent", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
                {show ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${votes.length ? (n / votes.length) * 100 : 0}%`, backgroundColor: picked ? c.pink : c.tan }} /> : null}
                <Row style={{ paddingHorizontal: 14 }}><T size={15} weight="bold" asis style={{ flex: 1 }}>{opt}</T>{show ? <T size={13.5} weight="black" color={c.muted2}>{n}</T> : null}</Row>
              </Pressable>
            );
          })}
          <T size={13} color={c.muted2}>{votes.length} vote{votes.length === 1 ? "" : "s"} · {myVote === undefined ? "tap to vote" : "tap yours again to take it back"}</T>
        </View>
      ) : null}
      {/* reactions, Discord-style: one pill per emoji, yours outlined, and a dashed + to add one */}
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {[...counts.entries()].map(([e, x]) => (
          <Pressable key={e} onPress={() => act(() => api.reactPost(p.id, e))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1.5, borderColor: x.mine ? c.rose : c.line, backgroundColor: x.mine ? c.pinkTint : c.card, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
            <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 16 }}>{e}</Text><T size={13.5} weight="black">{x.n}</T>
          </Pressable>
        ))}
        <Pressable accessibilityLabel="Add a reaction" onPress={onReact} style={({ pressed }) => ({ width: 40, height: 34, borderRadius: rad.md, ...polished(c), alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}><Icon name="plus" size={14} color={c.muted2} /></Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Comments" onPress={() => router.push(`/post/${p.id}`)} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}><Icon name="chat" size={15} color={c.muted2} /><T size={13} weight="bold" color={c.muted2}>reply</T></Pressable>
      </Row>
      </View>
    </View>
  );
}
const shortName = (n: string) => { const [a, b] = n.split(" "); return b ? `${a} ${b[0]}` : a; };

/** Officers posting: pick what it is, then a short form for it. */
function Composer({ orgId, step, setStep, done }: { orgId: string; step: "pick" | Kind | "recap"; setStep: (s: null | "pick" | Kind | "recap") => void; done: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [poll, setPoll] = useState<string[] | null>(null);
  const [btn, setBtn] = useState<null | "dues" | "org" | "link">(null);   // one button under the announcement
  const [btnUrl, setBtnUrl] = useState("");
  const [aud, setAud] = useState<"all" | "members" | "officers">("all");
  const [day, setDay] = useState("");
  const [where, setWhere] = useState("");
  const [home, setHome] = useState(true);
  const [busy, setBusy] = useState(false);
  const past = useQuery({ queryKey: ["orgPastEvents", orgId], queryFn: () => api.orgPastEvents(orgId), enabled: step === "recap" });
  const input = { minHeight: 50, borderRadius: rad.md, backgroundColor: c.soft, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: c.ink, fontFamily: fonts.body } as const;
  const label = (t: string) => <T size={13} weight="bold" color={c.tanInk} style={{ marginTop: 4 }}>{t}</T>;
  const card = (children: React.ReactNode) => <View style={{ padding: 16, borderRadius: rad.xl, backgroundColor: c.card, gap: 8 }}>{children}</View>;
  const go = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast(ok); done(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  if (step === "pick") {
    const row = (k: string, icon: IconName, tint: "pink" | "tan" | "butter" | "blue", t: string, sub: string, onPress: () => void) => (
      <Pressable key={k} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: rad.lg, ...pol(c, pressed ? c.line : c.soft), transform: [{ scale: pressed ? 0.985 : 1 }] })}>
        <View style={{ width: 42, height: 42, borderRadius: rad.md, backgroundColor: c[tint], alignItems: "center", justifyContent: "center", shadowColor: fx.shadow, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }}><Icon name={icon} size={18} color={c.ink} /></View>
        <View style={{ flex: 1 }}><T size={16} weight="black">{t}</T><T size={13.5} color={c.muted2}>{sub}</T></View>
      </Pressable>
    );
    return card(<>
      <Row style={{ marginBottom: 4 }}><T size={16} weight="black" style={{ flex: 1 }}>what are you posting?</T><Pressable accessibilityLabel="Close" onPress={() => setStep(null)} style={{ width: 34, height: 34, borderRadius: 17, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={c.ink} /></Pressable></Row>
      {row("a", "megaphone", "pink", "announcement", "news or updates, add a poll if you want", () => setStep("announcement"))}
      {row("e", "cal", "tan", "event", "goes on the board and in home", () => { setStep(null); router.push(`/compose?kind=event&org=${orgId}` as never); })}
      {row("s", "check", "butter", "save the date", "heads up for something big, details later", () => setStep("save_date"))}
      {row("r", "camera", "blue", "recap", "photo album from a past event", () => setStep("recap"))}
    </>);
  }
  if (step === "recap") return card(<>
    <T size={16} weight="black">which event?</T>
    {(past.data ?? []).map((e) => (
      <Pressable key={e.id} disabled={busy} onPress={() => go(async () => { const n = await addPhotosTo(e.id, (k) => toast(`adding ${k} photo${k === 1 ? "" : "s"}`)); if (!n) throw new Error("no photos picked"); }, "recap posted")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, ...pol(c, pressed ? c.line : c.soft)})}>
        <View style={{ width: 40, height: 40, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.tan }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
        <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2}>{new Date(e.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T></View>
        <Icon name="camera" size={16} color={c.muted2} />
      </Pressable>
    ))}
    {past.isSuccess && !past.data.length ? <T size={13.5} color={c.muted2}>no past events yet · recaps come after an event</T> : null}
    <Button kind="soft" label="cancel" onPress={() => setStep("pick")} />
  </>);
  if (step === "save_date") return card(<>
    <T size={13.5} color={c.muted2}>post it early, fill in details later. it shows up once now, then comes back in people's feeds a few days before.</T>
    {label("what's happening")}
    <TextInput maxFontSizeMultiplier={1.3} value={title} onChangeText={setTitle} placeholder="startup week" placeholderTextColor={c.ph} maxLength={120} style={input} />
    <Row gap={10} style={{ alignItems: "flex-start" }}>
      <View style={{ flex: 1, gap: 6 }}>{label("date")}<TextInput maxFontSizeMultiplier={1.3} value={day} onChangeText={setDay} placeholder="2027-02-14" placeholderTextColor={c.ph} maxLength={10} {...(Platform.OS === "web" ? ({ type: "date" } as object) : {})} style={input} /></View>
      <View style={{ flex: 1, gap: 6 }}>{label("where (optional)")}<TextInput maxFontSizeMultiplier={1.3} value={where} onChangeText={setWhere} placeholder="the union" placeholderTextColor={c.ph} maxLength={80} style={input} /></View>
    </Row>
    {label("a little teaser")}
    <TextInput maxFontSizeMultiplier={1.3} value={body} onChangeText={setBody} placeholder="speakers, a pitch comp, free food. schedule drops soon." placeholderTextColor={c.ph} multiline maxLength={600} style={[input, { minHeight: 100, textAlignVertical: "top" }]} />
    <Row gap={12} style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.soft }}>
      <View style={{ flex: 1 }}><T size={15} weight="black">also put it in home</T><T size={12.5} color={c.muted2}>shows as a save the date to people who'd be into it</T></View>
      <Toggle value={home} onValueChange={setHome} accessibilityLabel="Also put it in home" />
    </Row>
    <Row gap={10}>
      <Button kind="soft" label="cancel" style={{ flex: 1 }} onPress={() => setStep("pick")} />
      <Button label="post save the date" style={{ flex: 2 }} disabled={busy || !title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day)} onPress={() => go(() => api.postToBoard(orgId, { title, body, audience: home ? "all" : "members", extra: { type: "save_date", date: day + "T12:00:00", where: where.trim() || undefined, home } }), "posted to the board")} />
    </Row>
  </>);
  return card(<>
    {label("headline")}
    <TextInput maxFontSizeMultiplier={1.3} value={title} onChangeText={setTitle} placeholder="pitch night is saturday" placeholderTextColor={c.ph} maxLength={120} style={input} />
    {label("post")}
    <TextInput maxFontSizeMultiplier={1.3} value={body} onChangeText={setBody} placeholder="write as much as you need…" placeholderTextColor={c.ph} multiline maxLength={4000} style={[input, { minHeight: 140, textAlignVertical: "top" }]} />
    {poll ? (
      <View style={{ gap: 8 }}>
        {label("poll options")}
        {poll.map((o, i) => <TextInput maxFontSizeMultiplier={1.3} key={i} value={o} onChangeText={(v) => setPoll(poll.map((x, j) => (j === i ? v : x)))} placeholder={`option ${i + 1}`} placeholderTextColor={c.ph} maxLength={60} style={input} />)}
        <Row gap={14}>
          {poll.length < 6 ? <T size={13.5} weight="bold" color={c.tanInk} onPress={() => setPoll([...poll, ""])}>add an option</T> : null}
          <T size={13.5} weight="bold" color={c.muted2} onPress={() => setPoll(null)}>remove the poll</T>
        </Row>
      </View>
    ) : (
      <Pressable onPress={() => setPoll(["", ""])} style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 14, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
        <Icon name="poll" size={15} color={c.tanInk} /><T size={14} weight="bold" color={c.tanInk}>add a poll</T>
      </Pressable>
    )}
    {label("add a button")}
    <Row gap={8} style={{ flexWrap: "wrap" }}>
      {([[null, "none"], ["dues", "pay your dues"], ["org", "org page"], ["link", "a link"]] as const).map(([k, l]) => (
        <Pressable key={l} onPress={() => setBtn(k)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, justifyContent: "center", ...pol(c, btn === k ? c.pink : c.soft), borderWidth: 1.5, borderColor: btn === k ? c.rose : "transparent" }}><T size={14} weight="bold">{l}</T></Pressable>
      ))}
    </Row>
    {btn === "link" ? <TextInput maxFontSizeMultiplier={1.3} value={btnUrl} onChangeText={setBtnUrl} placeholder="https://…" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} maxLength={300} style={input} /> : null}
    {label("who sees this")}
    <Row gap={8} style={{ flexWrap: "wrap" }}>
      {([["all", "everyone (followers too)"], ["members", "members only"], ["officers", "e-board"]] as const).map(([k, l]) => (
        <Pressable key={k} onPress={() => setAud(k)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, justifyContent: "center", ...pol(c, aud === k ? c.pink : c.soft), borderWidth: 1.5, borderColor: aud === k ? c.rose : "transparent" }}><T size={13.5} weight="bold" color={aud === k ? c.pinkInk : c.ink}>{l}</T></Pressable>
      ))}
    </Row>
    <Row gap={10} style={{ marginTop: 6 }}>
      <Button kind="soft" label="cancel" style={{ flex: 1 }} onPress={() => setStep("pick")} />
      <Button label="post to board" style={{ flex: 2 }} disabled={busy || (!title.trim() && !body.trim()) || (!!poll && poll.filter((x) => x.trim()).length < 2)} onPress={() => go(() => api.postToBoard(orgId, { title, body, audience: aud, poll: poll ? poll.map((x) => x.trim()).filter(Boolean) : null, extra: btn && (btn !== "link" || /^https:\/\//i.test(btnUrl.trim())) ? { button: btn, ...(btn === "link" ? { url: btnUrl.trim() } : {}) } : undefined }), "posted to the board")} />
    </Row>
  </>);
}
