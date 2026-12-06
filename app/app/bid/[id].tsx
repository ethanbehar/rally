import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Loading, T, useToast, withSide } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

/** Bid day: tap through to open the envelope, then say yes or no. */
export default withSide(BidDay);
function BidDay() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { pop.setValue(0); Animated.timing(pop, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.5)), useNativeDriver: true }).start(); }, [step, pop]);
  const o = q.data?.org as any;
  if (!o) return <View style={{ flex: 1, backgroundColor: c.pink }}><Loading /></View>;
  const respond = async (yes: boolean) => {
    setBusy(true);
    try { await api.rushRespond(id, yes); qc.invalidateQueries({ queryKey: ["rush", id] }); qc.invalidateQueries({ queryKey: ["org", id] }); toast(yes ? "welcome · the chapter chat is in social" : "declined"); router.replace(`/org/${id}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const anim = { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: step === 2 ? c.blue : c.pink }}>
      <Pressable accessibilityLabel="Close" hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ alignSelf: "flex-end", padding: 16 }}><T size={14} weight="bold" color={c.pinkInk}>close</T></Pressable>
      <Pressable accessibilityLabel="Next" disabled={step === 2} onPress={() => setStep(step + 1)} style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 16 }}>
        {step === 0 ? (
          <Animated.View style={[{ alignItems: "center", gap: 12 }, anim]}><T size={15} weight="black" color={c.pinkInk}>bid day</T><T size={40} weight="display" center>something's here for you</T><T size={14} color={c.pinkInk}>tap to open</T></Animated.View>
        ) : step === 1 ? (
          <Animated.View style={[{ alignItems: "center", gap: 14 }, anim]}><View style={{ width: 220, height: 150, borderRadius: rad.lg, backgroundColor: c.card, alignItems: "center", justifyContent: "center", shadowColor: fx.shadow, shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } }}><T size={13} weight="black" color={c.muted2}>from</T><T size={22} weight="display" asis center>{o.name}</T></View><T size={14} color={c.pinkInk}>tap again</T></Animated.View>
        ) : (
          <Animated.View style={[{ alignItems: "center", gap: 14, alignSelf: "stretch" }, anim]}>
            <Avatar name={o.name} path={o.logo_path} id={o.id} size={96} square bg={o.color} />
            <T size={15} weight="black" color={c.blueInk}>you got a bid from</T>
            <T size={36} weight="display" asis center>{o.name}</T>
            {o.tagline ? <T size={15} asis center color={c.muted2}>{o.tagline}</T> : null}
            <View style={{ alignSelf: "stretch", gap: 8, marginTop: 10 }}>
              <Button label="accept" loading={busy} onPress={() => respond(true)} />
              <Button kind="outline" label="decline" disabled={busy} onPress={() => respond(false)} />
              <T size={12.5} color={c.muted2} center>no rush · you can decide later from the chapter's page</T>
            </View>
          </Animated.View>
        )}
      </Pressable>
    </SafeAreaView>
  );
}
