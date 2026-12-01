import { useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { useFriends, useMe, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { ActionList, Avatar, Sheet, T, useToast } from "./ui";

export type Shareable = { title: string; link: string };

/** Send something to friends: tap chats or friends to pick them, then send; or copy the link. */
export function ShareSheet({ item, onClose }: { item: Shareable | null; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const threads = useThreads();
  const friends = useFriends();
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const url = item ? `https://${process.env.EXPO_PUBLIC_DOMAIN}${item.link}` : "";
  const chats = (threads.data ?? []).filter((t) => t.kind !== "task").slice(0, 10).map((t) => {
    const others = t.members.map((m) => m.user).filter((u) => u.id !== me.data?.id);
    return { key: "t:" + t.id, name: t.name ?? others.map((u) => u.full_name).join(", "), path: t.kind === "dm" ? others[0]?.avatar_path : null, dmWith: t.kind === "dm" ? others[0]?.id : null };
  });
  const inDm = new Set(chats.map((x) => x.dmWith).filter(Boolean));
  const people = (friends.data ?? []).filter((f) => !inDm.has(f.id)).slice(0, 12).map((f) => ({ key: "u:" + f.id, name: f.full_name, path: f.avatar_path }));
  const rows = [...chats, ...people];
  const n = Object.values(picked).filter(Boolean).length;
  const close = () => { setPicked({}); onClose(); };
  const send = async () => {
    if (!item) return;
    setBusy(true);
    try {
      for (const key of Object.keys(picked).filter((k) => picked[k])) {
        const thread = key.startsWith("t:") ? key.slice(2) : await api.startDm(key.slice(2));
        await api.sendMessage(thread, `${item.title}\n${url}`);
      }
      toast(n === 1 ? "sent" : `sent to ${n} chats`);
      close();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!item} onClose={close} title="send to friends" sub={item?.title}>
      {rows.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
          {rows.map((r) => {
            const on = !!picked[r.key];
            return (
              <Pressable key={r.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={r.name} onPress={() => setPicked({ ...picked, [r.key]: !on })} style={{ width: "25%", alignItems: "center", gap: 5 }}>
                <View>
                  <Avatar name={r.name} path={r.path} size={52} />
                  {on ? <View style={{ position: "absolute", right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, backgroundColor: c.ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={11} color={c.bg} stroke={3} /></View> : null}
                </View>
                <T size={11.5} weight={on ? "bold" : "regular"} asis lines={1} style={{ maxWidth: 76, textAlign: "center" }}>{r.name.split(" ")[0]}</T>
              </Pressable>
            );
          })}
        </View>
      ) : <T size={14} color={c.muted2}>add friends to send things inside rally</T>}
      {n ? <Pressable accessibilityLabel="Send" disabled={busy} onPress={send} style={{ height: 48, borderRadius: 14, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}><T size={15} weight="bold" color={c.bg}>{busy ? "sending…" : `send${n > 1 ? ` to ${n}` : ""}`}</T></Pressable> : null}
      <ActionList items={[
        { label: "copy link", icon: "share", onPress: async () => {
          try { if (Platform.OS === "web") await navigator.clipboard.writeText(url); else await Share.share({ message: url }); toast(Platform.OS === "web" ? "link copied" : "shared"); } catch { toast("couldn't copy · try share instead"); }
          close();
        } },
        { label: "more ways to share", icon: "send", onPress: () => { const m = item!; close(); Share.share({ message: `${m.title} · ${url}` }).catch(() => {}); } },
      ]} />
    </Sheet>
  );
}
