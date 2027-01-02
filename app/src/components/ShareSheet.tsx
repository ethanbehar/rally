import { nameAmong } from "@/lib/format";
import { pol, polished, polishedInk } from "@/lib/frost";
import * as Clipboard from "expo-clipboard";
import { shareOut } from "@/lib/shareUrl";
import { shareHost } from "@/lib/shareHost";
import { queryClient } from "@/lib/queryClient";
import { Appear, Flip } from "./Motion";
import { found } from "@/lib/fold";
import { useEffect, useRef, useState } from "react";
import { Animated, Dimensions, Easing, Pressable, TextInput, View } from "react-native";
import { useFriends, useMe, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, SEARCH_BOX, Sheet, T, useToast } from "./ui";

/** `eventId` sends the event as a card in the chat (not a bare link). `outside` is the link to hand to other apps. */
export type Shareable = { title: string; link: string; eventId?: string; outside?: string };

/** Send something to friends. It opens small: the few people and group chats you talk to most recently. Search
 *  reaches every friend and group chat. Org channels aren't offered (an org posts its own events). One button at
 *  the bottom hands the link to anything outside rally. */
export function ShareSheet({ item, onClose }: { item: Shareable | null; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const threads = useThreads();
  const friends = useFriends();
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  // a line of your own to go with it ("we should go"); optional
  const [note, setNote] = useState("");
  // searching: the popup grows to nearly the full screen as the keyboard comes up, and shows more people
  const [seeking, setSeeking] = useState(false);
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(grow, { toValue: seeking ? 1 : 0, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false }).start(); }, [seeking, grow]);
  useEffect(() => { if (!item) setSeeking(false); }, [item]);
  // outside the app an event goes out as its public page (/e/…), which anyone can open and which carries the
  // title, time and picture for the preview; the in-app address would just ask them to sign in
  const url = item ? item.outside ?? `https://${process.env.EXPO_PUBLIC_DOMAIN}${item.link.replace(/^\/event\//, "/e/")}` : "";
  // your own chats only: one person, or a group chat. newest first (the chats list already is)
  const chats = (threads.data ?? []).filter((t) => (t.kind === "dm" || t.kind === "group") && !t.org_id && !t.home_id && !t.request).map((t) => {
    const others = t.members.map((m) => m.user).filter((u) => u.id !== me.data?.id);
    return { key: "t:" + t.id, name: t.name ?? others.map((u, _i, all) => nameAmong(u, all)).join(", "), path: t.kind === "dm" ? others[0]?.avatar_path : null, group: t.kind !== "dm", dmWith: t.kind === "dm" ? others[0]?.id : null };
  }).filter((x) => x.name);
  const inDm = new Set(chats.map((x) => x.dmWith).filter(Boolean));
  const people = (friends.data ?? []).filter((f) => !inDm.has(f.id)).map((f) => ({ key: "u:" + f.id, name: f.full_name, path: f.avatar_path, group: false, dmWith: f.id }));
  const all = [...chats, ...people];
  const find = q.trim().toLowerCase();
  const chosen = all.filter((r) => picked[r.key]);
  // nothing typed: the 5 most recent, plus anyone already ticked. typed: everyone who matches
  const rows = find ? all.filter((r) => found(r.name, find)).slice(0, 12)
    : [...chosen, ...all.filter((r) => !picked[r.key])].slice(0, Math.max(seeking ? 12 : 5, chosen.length));
  const n = chosen.length;
  const close = () => { setPicked({}); setQ(""); setNote(""); onClose(); };
  const send = async () => {
    if (!item) return;
    setBusy(true);
    try {
      for (const r of chosen) {
        const thread = r.key.startsWith("t:") ? r.key.slice(2) : await api.startDm(r.key.slice(2));
        // an event always goes in as its card, whoever opened this sheet (some callers only passed the link, so it
        // arrived as a bare link, Dec 20)
        const evId = item.eventId ?? item.link.match(/^\/event\/([0-9a-f]{8}-[0-9a-f-]{27})/i)?.[1];
        // the card carries the title and details, so the message is your note (or nothing you'd see) plus the link.
        // \u200b marks "no note": older copies of the app still show the title, this one shows the card alone
        const mine = note.trim();
        if (evId) { await api.shareEvent(thread, evId); if (mine) await api.sendMessage(thread, mine); }
        else await api.sendMessage(thread, mine ? `${mine}\n${url}` : `\u200b${item.title || "a link"}\n${url}`);
        // you sent it, so it isn't unread for you; and the chat (if it's open somewhere) shows it straight away
        await api.markRead(thread).catch(() => {});
        queryClient.invalidateQueries({ queryKey: ["messages", thread] });
      }
      queryClient.invalidateQueries({ queryKey: ["threads"] });
      toast(n === 1 ? "sent" : `sent to ${n} chats`);
      close();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const outside = async () => {
    // just the link: the preview card carries the name, and it pastes cleanly anywhere
    await shareOut(url);
    close();
  };
  return (
    <Sheet open={!!item} onClose={close} title="share" sub={item?.title || undefined} max={seeking ? "92%" : "72%"}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search friends and group chats" value={q} onChangeText={setQ} placeholder="search friends and group chats" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} onFocus={() => setSeeking(true)} onBlur={() => { if (!q.trim()) setSeeking(false); }}
          style={{ flex: 1, minWidth: 0, height: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
        {q ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ("")}><Icon name="close" size={13} color={c.muted2} /></Pressable> : null}
      </View>
      {!find && rows.length ? <T size={12.5} weight="bold" color={c.muted2}>{seeking ? "friends and chats" : "recent"}</T> : null}
      {rows.length ? (
        // a grid of faces, the way Instagram's share sheet does it: tap the people, then send (Dec 20: it was a list)
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
          {rows.map((r, i) => {
            const on = !!picked[r.key];
            return (
              <View key={r.key} style={{ width: "33.33%", alignItems: "center" }}>
              <Flip id={r.key} at={i} group="send">
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={r.name} onPress={() => setPicked({ ...picked, [r.key]: !on })}
                style={({ pressed }) => ({ alignItems: "center", gap: 5, width: 96, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ borderRadius: 36, borderWidth: 2.5, borderColor: on ? c.ink : "transparent", padding: 2 }}>
                  <Avatar name={r.name} path={r.path} size={62} />
                  {on ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={11} color={c.bg} stroke={3} /></View> : null}
                </View>
                <T size={12.5} weight={on ? "bold" : "semi"} asis center lines={2} style={{ lineHeight: 15 }}>{r.name}</T>
              </Pressable>
              </Flip>
              </View>
            );
          })}
        </View>
      ) : <T size={14} color={c.muted2} center style={{ paddingVertical: 14 }}>{find ? "no friend or group chat by that name" : "add friends to send things inside rally"}</T>}
      {n ? (
        <Appear>
          <View style={{ minHeight: 42, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, justifyContent: "center", paddingHorizontal: 12 }}>
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Add a message" value={note} onChangeText={setNote} placeholder="add a message (optional)" placeholderTextColor={c.ph} maxLength={200} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
          </View>
        </Appear>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityLabel="Copy link" onPress={async () => { try { await Clipboard.setStringAsync(url); toast("link copied"); } catch { toast("couldn't copy"); } }} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: pressed ? c.press : c.soft })}>
          <Icon name="link" size={14} color={c.ink} /><T size={13} weight="bold">copy link</T>
        </Pressable>
        <Pressable accessibilityLabel="Share to another app" onPress={outside} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, flex: n ? undefined : 1, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
          <Icon name="upload" size={14} color={c.ink} /><T size={13} weight="bold">{n ? "more" : "other apps"}</T>
        </Pressable>
        {n ? (
          <Pressable accessibilityLabel="Send" disabled={busy} onPress={send} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.sm, ...pol(c, pressed ? fx.inkDeep : c.ink), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: busy ? 0.6 : 1 })}>
            <Icon name="send" size={13} color={c.bg} /><T size={13} weight="bold" color={c.bg}>{busy ? "sending…" : `send${n > 1 ? ` to ${n}` : ""}`}</T>
          </Pressable>
        ) : null}
      </View>
      {/* room for the popup to grow into while searching */}
      <Animated.View style={{ height: grow.interpolate({ inputRange: [0, 1], outputRange: [0, Math.round(Dimensions.get("window").height * 0.3)] }) }} />
    </Sheet>
  );
}
/** sits at the top of the app, so any page can open it */
export function ShareHost() {
  const me = useMe(), [item, setItem] = useState<Shareable | null>(null), on = !!me.data;
  useEffect(() => { if (!on) return; shareHost.open = setItem; return () => { shareHost.open = null; }; }, [on]);
  return on ? <ShareSheet item={item} onClose={() => setItem(null)} /> : null;
}
