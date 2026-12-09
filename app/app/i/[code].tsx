// A club's invite link (rallyu.app/i/<code>): who it's from and a join button. Signed out, it remembers the link,
// sends you to sign up, and brings you back here after.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Avatar, Button, Empty, Loading, Screen, T, useToast } from "@/components/ui";
import { useSession } from "@/hooks/session";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function OrgInvite() {
  const c = useColors();
  const toast = useToast();
  const { code } = useLocalSearchParams<{ code: string }>();
  const session = useSession();
  const q = useQuery({ queryKey: ["orgInvite", code, !!session.session], queryFn: () => api.orgInviteInfo(String(code)), enabled: !!code });
  const [busy, setBusy] = useState(false);
  const i = q.data;
  if (q.isLoading) return <Loading />;
  if (!i) return <Screen title=""><Empty quiet title="that link doesn't work" sub="ask the club for a new one" /></Screen>;
  const join = async () => {
    if (!session.session) { await AsyncStorage.setItem("rally.invite", String(code)).catch(() => {}); router.replace("/join" as never); return; }
    setBusy(true);
    try { const id = await api.acceptOrgInvite(String(code)); toast(`you're in ${i.org.name}`); router.replace(`/org/${id}` as never); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title="">
      <View style={{ alignItems: "center", gap: 12, paddingTop: 30 }}>
        <Avatar name={i.org.name} path={i.org.logo_path} id={i.org.id} size={88} square bg={i.org.color ?? undefined} />
        <T size={13} weight="bold" color={c.muted2}>you're invited to join</T>
        <T size={28} weight="display" center asis>{i.org.name}</T>
        {i.org.tagline ? <T size={15} center asis color={c.muted2}>{i.org.tagline}</T> : null}
        <T size={13} color={c.muted2}>{i.school} · {i.members} {i.members === 1 ? "member" : "members"}</T>
        <View style={{ alignSelf: "stretch", marginTop: 10 }}>
          {i.mine ? <Button label="open the club" onPress={() => router.replace(`/org/${i.org.id}` as never)} />
            : i.ok ? <Button label={session.session ? `join ${i.org.name}` : "sign up to join"} loading={busy} onPress={join} />
            : <Empty quiet title="this link has ended" sub="ask the club for a new one" />}
        </View>
      </View>
    </Screen>
  );
}
