// What a channel offers: tap a channel's name at the top of the chat, or hold it in the list.
// Notifications, pinned messages, events and photos shared there, and for officers, renaming or deleting it.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Avatar, Button, Field, Row, Sheet, T, useToast } from "./ui";

export type ChannelLite = { id: string; name: string | null; org_id: string | null; officers_only?: boolean; unread?: boolean };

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
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!ch) { setRenaming(false); setSure(false); } }, [ch]);
  const done = () => { qc.invalidateQueries({ queryKey: ["threads"] }); if (ch?.org_id) qc.invalidateQueries({ queryKey: ["org", ch.org_id] }); };
  const go = (to: "pins" | "events" | "shared") => {
    onClose();
    const local = to === "pins" ? onPins : to === "events" ? onEvents : onShared;
    if (local) setTimeout(local, 220);
    else router.push(`/chat/${ch!.id}?open=${to}` as never);
  };
  const tile = (label: string, icon: IconName, onPress: () => void, on?: boolean) => (
    <Pressable key={label} accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 68, borderRadius: 14, backgroundColor: pressed ? c.press : on ? c.soft : c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", gap: 6, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <Icon name={icon} size={19} color={c.ink} />
      <T size={12} weight="bold">{label}</T>
    </Pressable>
  );
  const row = (label: string, icon: IconName, onPress: () => void, danger?: boolean, i = 0) => (
    <Pressable key={label} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
      <Icon name={icon} size={17} color={danger ? c.danger : c.ink} />
      <T size={15} weight="bold" asis color={danger ? c.danger : c.ink} style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
  const link = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/chat/${ch!.id}`;
  const rows: [string, IconName, () => void, boolean?][] = [
    ch?.unread
      ? ["mark as read", "check", async () => { onClose(); try { await api.markRead(ch!.id); done(); } catch (e) { toast(friendlyError(e)); } }] as [string, IconName, () => void]
      : ["mark unread", "eye", async () => { onClose(); try { await api.markUnread(ch!.id); done(); } catch (e) { toast(friendlyError(e)); } }] as [string, IconName, () => void],
    ["copy link", "link", async () => { onClose(); try { if (Platform.OS === "web") { await navigator.clipboard.writeText(link()); toast("link copied"); } else await Share.share({ message: link() }); } catch { toast("couldn't copy the link"); } }],
    ...(o ? [["open " + o.name, "layers", () => { onClose(); router.push(`/org/${o.id}`); }] as [string, IconName, () => void]] : []),
    ...(officer ? [["rename channel", "edit", () => { setName(ch?.name ?? ""); setRenaming(true); }] as [string, IconName, () => void]] : []),
    ...(officer && (ch?.name ?? "general") !== "general" ? [[sure ? "tap again to delete it for everyone" : "delete channel", "trash", async () => {
      if (!sure) { setSure(true); return; }
      onClose();
      try { await api.deleteOrgChannel(ch!.id); done(); toast("channel deleted"); if (onPins && router.canGoBack()) router.back(); } catch (e) { toast(friendlyError(e)); }
    }, true] as [string, IconName, () => void, boolean]] : []),
  ];
  return (
    <Sheet open={!!ch} onClose={onClose}>
      {renaming ? (
        <View style={{ gap: 10 }}>
          <T size={21} weight="display">rename channel</T>
          <Field value={name} onChangeText={(v) => setName(v.toLowerCase().replace(/\s+/g, "-"))} maxLength={30} placeholder="channel-name" />
          <Button label="save" disabled={!name.trim()} onPress={async () => { try { await api.renameOrgChannel(ch!.id, name.trim()); done(); qc.invalidateQueries({ queryKey: ["thread", ch!.id] }); setRenaming(false); onClose(); toast("renamed"); } catch (e) { toast(friendlyError(e)); } }} />
        </View>
      ) : (
        <>
          <Row gap={12}>
            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
              <T size={26} color={c.muted2} style={{ marginTop: -2 }}>#</T>
              {ch?.officers_only ? <View style={{ position: "absolute", right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="lock" size={11} color={c.muted2} /></View> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={21} weight="display" asis lines={1}>{ch?.name ?? "general"}</T>
              {o ? <Row gap={6}><Avatar name={o.name} path={o.logo_path} size={16} square bg={o.color} /><T size={13} color={c.muted2} asis lines={1}>{o.name}{ch?.officers_only ? " · officers only" : ""}</T></Row> : null}
            </View>
          </Row>
          <Row gap={8}>
            {tile(muted.data ? "muted" : "notifications", "bell", async () => { try { await api.setChatMuted(ch!.id, !muted.data); await muted.refetch(); toast(muted.data ? "notifications on" : "muted · mentions still reach you"); } catch (e) { toast(friendlyError(e)); } }, !!muted.data)}
            {tile("pinned", "pin", () => go("pins"))}
            {tile("events", "cal", () => go("events"))}
            {tile("photos", "camera", () => go("shared"))}
          </Row>
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
            {rows.map(([l, ic, fn, d], i) => row(l, ic, fn, d, i))}
          </View>
        </>
      )}
    </Sheet>
  );
}
