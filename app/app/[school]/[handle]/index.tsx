// rallyu.app/<school>/<handle>, a club's short link (rallyu.app/rpi/ski): finds the club and opens its page. A handle
// the club used to have still works for 60 days after it changed it.
import { schoolKey } from "@/lib/schoolKey";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Button, Empty, Loading, Screen } from "@/components/ui";
import * as api from "@/lib/api";
import { supabase } from "@/lib/supabase";

export default function ClubShortLink() {
  const { school, handle } = useLocalSearchParams<{ school: string; handle: string }>();
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!school || !handle) return;
    api.resolveHandle(String(school), String(handle)).then((r) => {
      if (!r) { setGone(true); return; }
      const qs = Platform.OS === "web" && typeof location !== "undefined" ? location.search : "";
      // signed in (the app, or the web app): the club itself. anyone else: its public page (search engines know it
      // by that address), which counts the ?s= sharer and offers sign-up
      supabase.auth.getSession().then(({ data }) => {
        const inApp = Platform.OS !== "web" || !!data.session;
        router.replace((inApp ? `/org/${r.id}` : `/clubs/${r.school}/${r.slug}${qs}`) as never);
      });
    }, () => setGone(true));
  }, [school, handle]);
  if (!gone) return <Loading />;
  return (
    <Screen title="">
      <View style={{ gap: 12 }}>
        <Empty quiet title="no club at that link" sub="it may have a new name. find it in the club list." />
        <Button kind="soft" label="see the clubs" onPress={() => router.replace(`/clubs/${schoolKey(String(school))}` as never)} />
      </View>
    </Screen>
  );
}
