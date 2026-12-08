// What a phone opens after scanning a golden egg sticker. Signed in, the egg counts straight away. Signed out, it says
// what this is and keeps the code, so the egg counts as soon as they've signed in.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { GoldenEgg, ScanResult } from "@/components/EggHunt";
import { Button, Loading, Screen, T } from "@/components/ui";
import { useSession } from "@/hooks/session";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function EggScan() {
  const c = useColors();
  const qc = useQueryClient();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, ready } = useSession();
  const [r, setR] = useState<api.HuntScan | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (!ready || !code) return;
    if (!session) { AsyncStorage.setItem("rally.egg", String(code)).catch(() => {}); return; }
    if (once.current) return; once.current = true;
    AsyncStorage.removeItem("rally.egg").catch(() => {});
    api.huntScan(String(code)).then((x) => { setR(x); qc.invalidateQueries({ queryKey: ["hunt"] }); }).catch((e) => setErr(friendlyError(e)));
  }, [ready, session, code]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (ready && !session) return (
    <Screen title="golden egg" back={false}>
      <View style={{ alignItems: "center", gap: 12, paddingTop: 30 }}>
        <GoldenEgg size={110} />
        <T size={24} weight="display" center>you found a golden egg</T>
        <T size={14.5} color={c.muted2} center>it's part of rally's egg hunt. sign in with your school email and it counts toward your set.</T>
      </View>
      <Button label="sign in to count it" onPress={() => router.replace("/sign-in" as never)} />
    </Screen>
  );
  return (
    <Screen title="golden egg hunt">
      {err ? <T size={15} color={c.danger} center>{err}</T> : r ? <ScanResult r={r} /> : <Loading />}
      {r?.ok ? <Button kind="soft" label="see the hunt" onPress={() => router.replace("/hunt" as never)} /> : null}
    </Screen>
  );
}
