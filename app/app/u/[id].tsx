import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { ReportSheet } from "@/components/ReportSheet";
import { ActionList, Avatar, Button, IconButton, Loading, Row, Screen, Sheet, T, VerifiedBadge, useToast, SheetScreen } from "@/components/ui";
import { BANNERS } from "@/components/ui";
import { useFriends, useMe, useProfile } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function ProfileScreen() {
  const c = useColors();
  const toast = useToast();
  const { id, share } = useLocalSearchParams<{ id: string; share?: string }>();
  const p = useProfile(id);
  const me = useMe();
  const friends = useFriends();
  const [menu, setMenu] = useState(false);
  const [rep, setRep] = useState(false);
  const shareName = (p.data as any)?.full_name;
  useEffect(() => {
    if (share === "1" && shareName) Share.share({ message: `${shareName} on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${id}` }).catch(() => {});
  }, [share, shareName, id]);
  if (!p.data || !me.data) return <Screen title=""><Loading /></Screen>;
  const u = p.data as any;
  const isMe = u.id === me.data.id;
  const isFriend = (friends.data ?? []).some((f) => f.id === u.id);
  const pills = [u.class_year ? `class of '${String(u.class_year).slice(2)}` : null, u.major, u.pronouns, u.hometown ? "from " + u.hometown : null].filter(Boolean) as string[];

  return (
    <SheetScreen>
      {!isMe ? <View style={{ position: "absolute", right: 8, top: 22, zIndex: 3 }}><IconButton name="more" label="More" onPress={() => setMenu(true)} /></View> : null}
      <Image source={u.banner_path ? { uri: publicUrl("media", u.banner_path)! } : BANNERS.profile} style={{ height: 130, marginHorizontal: -16, marginTop: -16, marginBottom: -46 }} contentFit="cover" />
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ borderRadius: 46, borderWidth: 4, borderColor: c.bg }}><Avatar name={u.full_name} path={u.avatar_path} size={84} /></View>
        <View style={{ flex: 1, paddingBottom: 6 }}>
          <Row gap={5}><T size={23} weight="display" asis>{u.full_name}</T>{u.verified ? <VerifiedBadge size={17} /> : null}</Row>
          {isMe ? <T size={12.5} weight="bold" color={c.muted2}>this is what others see</T> : null}
        </View>
      </Row>
      {u.bio ? <T size={15} asis>{u.bio}</T> : null}
      {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pills.map((x) => <View key={x} style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="bold" asis>{x}</T></View>)}</View> : null}
      {u.interests?.length ? <View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>into</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{(u.interests as string[]).map((x) => <View key={x} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: c.soft }}><T size={12.5} weight="bold">{x}</T></View>)}</View></View> : null}
      {!isMe ? (
        <Row>
          <Button label="message" style={{ flex: 1 }} onPress={async () => { try { router.push(`/chat/${await api.startDm(u.id)}`); } catch (e) { toast(friendlyError(e)); } }} />
          <Button kind="soft" label={isFriend ? "friends" : "add friend"} style={{ flex: 1 }} onPress={async () => {
            try { if (isFriend) { await api.removeFriend(u.id); toast("removed from friends"); } else { const st = await api.requestFriend(u.id); toast(st === "accepted" ? "you're friends now" : "request sent"); } friends.refetch(); } catch (e) { toast(friendlyError(e)); }
          }} />
        </Row>
      ) : <Button kind="soft" label="edit profile" onPress={() => router.push("/settings?edit=1")} />}
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <ActionList items={[
          { label: "report", icon: "flag" as const, onPress: () => { setMenu(false); setRep(true); } },
          { label: "block", icon: "close" as const, danger: true, onPress: async () => { setMenu(false); try { await api.blockUser(u.id); toast("blocked · they can't see you or message you"); router.back(); } catch (e) { toast(friendlyError(e)); } } },
        ]} />
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: u.id, name: u.full_name } : null} onClose={() => setRep(false)} />
    </SheetScreen>
  );
}
