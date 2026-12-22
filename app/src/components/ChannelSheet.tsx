// What a channel offers: hold it in the list, or tap its name at the top of the chat. Laid out like Discord's:
// the org's picture and #name at the top, then cards of actions. Officers also get the channel's own setup:
// rename it, move it up or down, into another category, or delete it.
import { SpaceModsSheet } from "./SpaceMods";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import * as layout from "@/lib/channelLayout";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { HoldSheet, type HoldItem } from "./HoldSheet";
import { ReorderSheet } from "./ReorderSheet";
import { Icon } from "./Icon";
import { Avatar, Button, Field, T, useToast } from "./ui";

export type ChannelLite = { id: string; name: string | null; org_id: string | null; officers_only?: boolean; unread?: boolean; category?: string | null; forum?: boolean };

export function ChannelSheet({ channel, onClose, onPins, onEvents, onShared }: {
  channel: ChannelLite | null;
  onClose: () => void;
  /** inside the chat these open there; from the list they open the chat with that panel up */
  onPins?: () => void;
  onEvents?: () => void;
  onShared?: () => void;
}) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const ch = channel;
  const org = useOrg(ch?.org_id ?? "");
  const o = org.data?.org as any;
  const mine = ((org.data?.members ?? []) as any[]).find((m) => m.user?.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const muted = useQuery({ queryKey: ["thread", ch?.id, "muted"], queryFn: () => api.chatMuted(ch!.id), enabled: !!ch });
  const [mode, setMode] = useState<null | "rename" | "move">(null);
  const [name, setName] = useState("");
  const [newCat, setNewCat] = useState("");
  const [sure, setSure] = useState(false);
  const [reorder, setReorder] = useState(false);
  const [modsFor, setModsFor] = useState<string | null>(null);
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  // the org to reorder, kept after this sheet closes (the reorder list opens once it has)
  const reorderOrg = useRef<string | null>(null); if (ch?.org_id) reorderOrg.current = ch.org_id;
  useEffect(() => { if (!ch) { setMode(null); setSure(false); setNewCat(""); } }, [ch]);
  const done = () => { qc.invalidateQueries({ queryKey: ["threads"] }); if (ch?.org_id) qc.invalidateQueries({ queryKey: ["org", ch.org_id] }); };
  const act = (fn: () => Promise<unknown>, msg?: string) => async () => { try { await fn(); done(); if (msg) toast(msg); } catch (e) { toast(friendlyError(e)); } };
  const go = (to: "pins" | "events" | "shared") => {
    const local = to === "pins" ? onPins : to === "events" ? onEvents : onShared;
    if (local) setTimeout(local, 20);
    else router.push(`/chat/${ch!.id}?open=${to}` as never);
  };
  const link = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/chat/${ch!.id}`;
  const cats = ((o?.channel_categories ?? []) as string[]);
  const nm = ch?.name ?? "general";

  const groups: HoldItem[][] = !ch ? [] : [
    [
      ...(o ? [{ label: "invite", icon: "addfriend", onPress: () => { Share.share({ message: `join ${o.name} on rally · ${api.shareLink("o", o, (me.data)?.ref_code)}` }).catch(() => {}); } } as HoldItem] : []),
      { label: "copy link", icon: "link", onPress: async () => { try { if (Platform.OS === "web") { await navigator.clipboard.writeText(link()); toast("link copied"); } else await Share.share({ message: link() }); } catch { toast("couldn't copy the link"); } } },
    ],
    [
      ch.unread
        ? { label: "mark as read", icon: "eye", onPress: act(() => api.markRead(ch.id)) }
        : { label: "mark unread", icon: "eye", onPress: act(() => api.markUnread(ch.id)) },
      { label: muted.data ? "unmute channel" : "mute channel", icon: muted.data ? "bell" : "bellOff", onPress: async () => { try { await api.setChatMuted(ch.id, !muted.data); await muted.refetch(); toast(muted.data ? "notifications on" : "muted · mentions still reach you"); } catch (e) { toast(friendlyError(e)); } } },
    ],
    [
      { label: "pinned messages", icon: "pushpin", onPress: () => go("pins") },
      { label: "events shared here", icon: "cal", onPress: () => go("events") },
      { label: "photos", icon: "camera", onPress: () => go("shared") },
    ],
    // a space's chat (a class year, a hall) has student moderators instead of officers
    ...(!ch.org_id ? [[{ label: "moderators", icon: "star", onPress: () => setTimeout(() => setModsFor(ch.id), 250) } as HoldItem]] : []),
    ...(officer && o ? [[
      { label: "rename channel", icon: "edit", keepOpen: true, onPress: () => { setName(nm); setMode("rename"); } },
      { label: "reorder channels", icon: "list", onPress: () => setReorder(true) },
      { label: "move to a category", icon: "folder", keepOpen: true, right: ch.category ?? "", onPress: () => setMode("move") },
      // who's in it, changeable after it's made (mods only). general always stays open
      ...(nm !== "general" ? [{ label: ch.officers_only ? "open it to everyone in the org" : "make it officers only", icon: "lock", right: ch.officers_only ? "officers" : "everyone", onPress: act(() => api.setChannelAccess(ch.id, !ch.officers_only), ch.officers_only ? "everyone in the org can see it now" : "only officers can see it now") } as HoldItem] : []),
    ] as HoldItem[], ...(nm !== "general" ? [[
      { label: sure ? "tap again to delete it for everyone" : "delete channel", icon: "trash", danger: true, keepOpen: !sure, onPress: sure ? act(async () => { await api.deleteOrgChannel(ch.id); if (onPins && router.canGoBack()) router.back(); }, "channel deleted") : () => setSure(true) },
    ] as HoldItem[]] : [])] : []),
  ];

  const pic = o ? <Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square bg={o.color} /> : <View style={{ width: 44, height: 44, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="hash" size={19} stroke={2} color={c.muted2} /></View>;
  return (
    <>
    <ReorderSheet orgId={reorder ? reorderOrg.current : null} open={reorder} onClose={() => setReorder(false)} />
    <HoldSheet open={!!ch} onClose={onClose} pic={pic} title={(ch?.forum ? "" : "#") + nm} sub={o ? `${o.name}${ch?.officers_only ? " · officers only" : ""}` : undefined} groups={groups}>
      {mode === "rename" ? (
        <View style={{ gap: 10 }}>
          <Field value={name} onChangeText={(v) => setName(v.toLowerCase().replace(/\s{2,}/g, " "))} maxLength={24} placeholder="channel name" autoFocus />
          <Button label="save" disabled={name.trim().length < 2} onPress={async () => { try { await api.renameOrgChannel(ch!.id, name.trim()); done(); qc.invalidateQueries({ queryKey: ["thread", ch!.id] }); onClose(); toast("renamed"); } catch (e) { toast(friendlyError(e)); } }} />
        </View>
      ) : mode === "move" && o ? (
        <View style={{ gap: 8 }}>
          {[null, ...cats].map((k) => {
            const here = (ch?.category ?? null) === k;
            return (
              <Pressable key={k ?? "-"} disabled={here} onPress={async () => { onClose(); try { await layout.moveChannel(o.id, ch!.id, k); done(); toast(k ? `moved to ${k}` : "moved to the top"); } catch (e) { toast(friendlyError(e)); } }}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 14, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, opacity: here ? 0.5 : 1 })}>
                <Icon name="folder" size={16} color={c.muted2} />
                <T size={15.5} weight="semi" asis style={{ flex: 1 }}>{k ?? "top (no category)"}</T>
                {here ? <T size={12.5} color={c.muted2}>here now</T> : null}
              </Pressable>
            );
          })}
          <Field value={newCat} onChangeText={setNewCat} maxLength={30} placeholder="or a new category" />
          <Button small label="make it and move here" disabled={!newCat.trim()} onPress={async () => { const k = newCat.trim().toLowerCase(); onClose(); try { await layout.moveChannel(o.id, ch!.id, k); done(); toast(`moved to ${k}`); } catch (e) { toast(friendlyError(e)); } }} />
        </View>
      ) : null}
    </HoldSheet>
    <SpaceModsSheet threadId={modsFor} open={!!modsFor} onClose={() => setModsFor(null)} team={teamRole.data === "admin" || teamRole.data === "mod"} />
    </>
  );
}
