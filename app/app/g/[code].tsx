import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Empty, Loading, Screen } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";

/** A group chat's invite link: joins you and opens the chat. */
export default function JoinGroup() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!code) return;
    api.joinGroup(code).then((t) => router.replace(`/chat/${t}`)).catch((e) => setErr(friendlyError(e)));
  }, [code]);
  return (
    <Screen title="group chat">
      {err ? <View style={{ gap: 12 }}><Empty quiet title="couldn't join" sub={err} /><Button kind="soft" label="go to social" onPress={() => router.replace("/social")} /></View> : <Loading />}
    </Screen>
  );
}
