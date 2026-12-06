import { paymentsAvailable, useStripeIdentity } from "@/lib/pay";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Image, Platform, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Card, Row, Screen, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { useColors, fx } from "@/lib/theme";

const WHY: Record<string, string> = {
  cash: "cashing out needs the check, so we know who we're paying",
  org: "running an org needs the check, so members know who's in charge",
  name: "you changed your name · scan your id again to get the check back",
};

/** The checkmark: scan your student ID, then a selfie matched to the ID photo (Stripe Identity). */
export default function Verify() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const { why, done } = useLocalSearchParams<{ why?: string; done?: string }>();
  // back from the web id check
  useEffect(() => {
    if (!done) return;
    toast("submitted · your check shows up in a minute or two");
    const t = setTimeout(() => qc.invalidateQueries({ queryKey: ["me"] }), 12_000);
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const { status, present, loading } = useStripeIdentity(async () => {
    const s = await api.startVerification();
    return { sessionId: s.session_id, ephemeralKeySecret: s.ephemeral_key, brandLogo: Platform.OS === "web" ? (undefined as never) : Image.resolveAssetSource(require("../assets/icon.png")), ...({ url: s.url } as object) };
  });

  useEffect(() => {
    if (status === "FlowCompleted") {
      toast("submitted · your check shows up in a minute or two");
      setTimeout(() => qc.invalidateQueries({ queryKey: ["me"] }), 15_000);
      router.back();
    } else if (status === "FlowFailed") toast("that didn't go through · try again in good light");
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me.data?.verified) {
    return (
      <Screen title="verified">
        <Row><Icon name="verified" size={28} color={fx.washSkyBlue} fill={fx.washSkyBlue} /><T size={18} weight="display">you have the check</T></Row>
        <T size={14} color={c.muted2}>it shows next to your name everywhere. changing your name removes it until you scan your id again.</T>
      </Screen>
    );
  }
  return (
    <Screen title="get the verified check">
      {why && WHY[why] ? <T size={14} weight="black" color={c.roseInk}>{WHY[why]}</T> : null}
      <T size={14} color={c.muted2}>scan your student id, then take a quick selfie. we match your face to your id photo. the images are handled by our verification partner and nobody at your school sees them.</T>
      <Row>
        <Card style={{ flex: 1, alignItems: "center" }}><Icon name="idcard" size={44} color={c.muted2} stroke={1.4} /><T size={12} weight="bold">1 · your student id</T></Card>
        <Card style={{ flex: 1, alignItems: "center" }}><Icon name="camera" size={44} color={c.muted2} stroke={1.4} /><T size={12} weight="bold">2 · a quick selfie</T></Card>
      </Row>
      <View style={{ gap: 8 }}>
        {["a check next to your name everywhere", "needed to cash out money from tasks", "needed to start or run an org"].map((t) => (
          <Row key={t} gap={8}><Icon name="check" size={15} color={fx.washSkyBlue} stroke={3} /><T size={13} color={c.muted2}>{t}</T></Row>
        ))}
      </View>
      {paymentsAvailable ? <Button label="start" loading={loading} onPress={present} /> : <T size={14} weight="bold" center>the id check isn't switched on yet</T>}
    </Screen>
  );
}
