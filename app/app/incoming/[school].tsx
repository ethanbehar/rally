import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, T } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Got in but no school email yet: ask to join your class with a personal email and your acceptance letter. */
export default function JoinIncoming() {
  const c = useColors();
  const { school } = useLocalSearchParams<{ school: string }>();
  const info = useQuery({ queryKey: ["incomingPublic", school], queryFn: () => api.incomingPublic(school) });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [letter, setLetter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const yy = info.data ? "'" + String(info.data.year).slice(2) : "";
  const field = { minHeight: 50, borderRadius: rad.md, paddingHorizontal: 14, backgroundColor: c.soft, fontSize: 16, color: c.ink, fontFamily: fonts.body } as const;
  const pick = async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 }); if (!r.canceled) setLetter(r.assets[0].uri); };
  const send = async () => {
    setBusy(true); setErr("");
    try { await api.requestIncoming(school, email.trim(), name.trim(), letter); setDone(true); } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 56, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: "100%", maxWidth: 520, gap: 14 }}>
        <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/visit/${school}`))} style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={17} color={c.ink} /></Pressable>
        {done ? (
          <>
            <T size={32} weight="display">you're on the list</T>
            <T size={15} color={c.muted2}>a student mod checks your letter, usually within a day. then sign in with {email.trim() || "that email"} and you'll land right in the class of {yy} chat.</T>
            <Button label="sign in" onPress={() => router.push("/sign-in")} />
          </>
        ) : (
          <>
            <T size={32} weight="display">join the class of {yy}</T>
            <T size={15} color={c.muted2}>got in to {String(school).toUpperCase()}? meet the people you'll start with: {info.data?.admitted ?? 0} admitted so far, plus current students who answer questions.</T>
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Your name" value={name} onChangeText={setName} placeholder="your full name" placeholderTextColor={c.ph} autoCapitalize="words" maxLength={60} style={field} />
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Your email" value={email} onChangeText={setEmail} placeholder="your email · any email works" placeholderTextColor={c.ph} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} style={field} />
            <Pressable onPress={pick} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, padding: 12, borderRadius: rad.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
              {letter ? <Image source={{ uri: letter }} style={{ width: 48, height: 48, borderRadius: rad.sm }} contentFit="cover" /> : <View style={{ width: 48, height: 48, borderRadius: rad.md, backgroundColor: c.blue, alignItems: "center", justifyContent: "center" }}><Icon name="upload" size={20} color={c.blueInk} /></View>}
              <View style={{ flex: 1 }}><T size={15} weight="bold">{letter ? "letter added" : "add your acceptance letter"}</T><T size={12.5} color={c.muted2}>a screenshot is fine. only the mods who check it can see it.</T></View>
            </Pressable>
            {err ? <T size={13.5} color={c.roseInk}>{err}</T> : null}
            <Button label="ask to join" loading={busy} disabled={name.trim().length < 2 || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim()) || !letter} onPress={send} />
            <T size={12.5} color={c.muted2}>until your school email works you'll only see your class's space. once classes start, sign in with your school email and everything opens up.</T>
          </>
        )}
      </View>
    </ScrollView>
  );
}
