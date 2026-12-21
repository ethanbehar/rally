import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Easing, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Loading, T, useToast, withSide, SideFrame } from "@/components/ui";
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
  const o = q.data?.org;
  if (!o) return <View style={{ flex: 1, backgroundColor: c.pink }}><Loading /></View>;
  if (step === 3) return <Welcome orgId={id} />;
  const respond = async (yes: boolean) => {
    setBusy(true);
    try {
      await api.rushRespond(id, yes); qc.invalidateQueries({ queryKey: ["rush", id] }); qc.invalidateQueries({ queryKey: ["greek"] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); await qc.invalidateQueries({ queryKey: ["org", id] });
      if (yes) setStep(3); else { toast("declined"); router.replace(`/org/${id}`); }
    }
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
              <Button kind="outline" label="decline" disabled={busy} onPress={() => Alert.alert(`decline the bid from ${o.name}?`, "this can't be taken back", [{ text: "not yet", style: "cancel" }, { text: "decline", style: "destructive", onPress: () => respond(false) }])} />
              <T size={12.5} color={c.muted2} center>no rush · you can decide later from the chapter's page</T>
            </View>
          </Animated.View>
        )}
      </Pressable>
    </SafeAreaView>
  );
}

/** After saying yes: meet the chapter, your new member educator, and what's on in your first week. */
function Welcome({ orgId }: { orgId: string }) {
  const c = useColors();
  const toast = useToast();
  const q = useOrg(orgId);
  const [going, setGoing] = useState<Record<string, boolean>>({});
  const o = q.data?.org;
  const members = ((q.data?.members ?? []) as any[]);
  const nme = members.find((m) => /new member|educator|\bnme\b/i.test(m.title ?? "")) ?? members.find((m) => m.role === "owner");
  const week = ((q.data?.events ?? []) as api.EventRow[]).filter((e) => { const t = new Date(e.starts_at).getTime(); return t > Date.now() - 3 * 36e5 && t < Date.now() + 10 * 864e5; }).slice(0, 6);
  if (!o) return <View style={{ flex: 1, backgroundColor: c.sage }}><Loading /></View>;
  return (
    <SideFrame>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 12, borderRadius: rad.xl, backgroundColor: c.sage }}>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={72} square bg={o.color} />
          <T size={32} weight="display" color={c.sageInk}>welcome home</T>
          <T size={14.5} color={c.sageInk} center asis style={{ paddingHorizontal: 20 }}>you accepted your bid to {o.name}. the chapter chat is in social, and they already know you're coming.</T>
        </View>
        <T size={18} weight="display">meet your chapter</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {members.slice(0, 14).map((m) => (
            <Pressable key={m.user.id} onPress={() => router.push(`/u/${m.user.id}` as never)} style={{ width: 62, alignItems: "center", gap: 4 }}>
              <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={50} />
              <T size={11.5} weight="bold" asis lines={1}>{m.user.full_name.split(" ")[0]}</T>
            </Pressable>
          ))}
        </ScrollView>
        {nme ? (
          <Pressable onPress={async () => { try { router.push(`/chat/${await api.startDm(nme.user.id)}` as never); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Avatar name={nme.user.full_name} path={nme.user.avatar_path} id={nme.user.id} size={44} />
            <View style={{ flex: 1 }}><T size={12} weight="black" color={c.muted2}>{/new member|educator|nme/i.test(nme.title ?? "") ? "your new member educator" : "the person who runs it"}</T><T size={15.5} weight="black" asis>{nme.user.full_name} · message them anything</T></View>
            <Icon name="dm" size={17} color={c.ink} />
          </Pressable>
        ) : null}
        <T size={18} weight="display">your first week</T>
        {week.length ? week.map((e) => (
          <View key={e.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            <Pressable style={{ flex: 1 }} onPress={() => router.push(`/event/${e.id}` as never)}>
              <T size={14.5} weight="black" asis lines={1}>{e.title}</T>
              <T size={12.5} color={c.muted2}>{new Date(e.starts_at).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "")}{e.location_name ? ` · ${e.location_name}` : ""}</T>
            </Pressable>
            <Pressable onPress={async () => { try { await api.rsvp(e.id, "going"); setGoing({ ...going, [e.id]: true }); } catch (er) { toast(friendlyError(er)); } }} style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", ...pol(c, going[e.id] ? c.sage : c.ink)}}>
              <T size={12.5} weight="bold" color={going[e.id] ? c.sageInk : c.bg}>{going[e.id] ? "going ✓" : "i'll be there"}</T>
            </Pressable>
          </View>
        )) : <T size={14} color={c.muted2}>nothing on the calendar yet. your chapter will post here and in the chat.</T>}
        <Button label="open the chapter" onPress={() => router.replace(`/org/${orgId}` as never)} />
      </ScrollView>
    </SafeAreaView>
    </SideFrame>
  );
}
