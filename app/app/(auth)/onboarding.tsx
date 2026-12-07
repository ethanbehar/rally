import { MarkMaker } from "@/components/MarkMaker";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Row, Screen, T, useToast } from "@/components/ui";
import { useOrgs, useSuggestions } from "@/hooks/data";
import * as api from "@/lib/api";
import { hashPhone } from "@/lib/contacts";
import { registerForPush } from "@/lib/push";
import { askForLocation } from "@/lib/location";
import { shortName } from "@/lib/names";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { useQueryClient } from "@tanstack/react-query";

const YEARS = () => { const y = new Date().getFullYear(); return [y, y + 1, y + 2, y + 3, y + 4]; };

export default function Onboarding() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [year, setYear] = useState<number | null>(null);
  const [major, setMajor] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [phone, setPhone] = useState("");
  const [joined, setJoined] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const sugg = useSuggestions();
  const orgs = useOrgs();

  const pick = async (camera: boolean) => {
    const fn = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    if (camera) { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) return; }
    const r = await fn({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8, cameraType: ImagePicker.CameraType.front });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  };

  // done: straight onto home, where tonight's events and the welcome card are waiting
  const finish = async () => {
    setBusy(true);
    try { await api.updateMe({ onboarded: true }); await qc.invalidateQueries({ queryKey: ["me"] }); router.replace("/"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const next = async () => {
    setBusy(true);
    try {
      if (step === 0) {
        await api.setName(name);
        const avatar_path = photo ? await uploadImage("avatars", photo) : undefined;
        await api.updateMe({ class_year: year, major: major.trim() || null, ...(avatar_path ? { avatar_path } : {}) });
      }
      if (step === 1) {
        await Promise.all(Object.keys(added).filter((k) => added[k]).map((id) => api.requestFriend(id)));
        // optional: a number so friends who have it saved find you. only a one-way code of it is kept
        if (phone.trim()) { const h = await hashPhone(phone); if (!h) { toast("that doesn't look like a phone number"); return; } await api.setPhone(h).catch(() => {}); }
      }
      if (step === 2) await Promise.all(Object.keys(joined).filter((k) => joined[k]).map((id) => api.joinOrg(id)));
      if (step === 3) await askForLocation().catch(() => {});
      if (step === 4) {
        await registerForPush().catch(() => {});
        setStep(5);   // last: the wall
        return;
      }
      // nobody to add or nothing to join yet (a brand-new campus): don't show an empty page
      let n = step + 1;
      if (n === 1 && !sugg.data?.length) n = 2;
      if (n === 2 && !orgs.data?.length) n = 3;
      // that's sign-up done. location is asked the first time you turn it on from the map, and notifications the
      // first time you save an event or claim a task: at the moment each is useful, not three pop-ups in a row
      if (n >= 3) {
        await api.updateMe({ onboarded: true });
        await qc.invalidateQueries({ queryKey: ["me"] });
        router.replace("/");
        return;
      }
      setStep(n);
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const canNext = step !== 0 || (name.trim().split(/\s+/).length >= 2 && !!year);
  const addedAny = Object.values(added).some(Boolean);

  return (
    <Screen>
      <Row gap={4}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.rose : c.line }} />)}</Row>

      {step === 0 && (
        <View style={{ gap: 16 }}>
          <T size={28} weight="display">who are you?</T>
          <Row gap={14}>
            <Pressable onPress={() => pick(true)}>
              <View>
                <Avatar name={name || "?"} uri={photo} size={76} />
                <View style={{ position: "absolute", right: -3, bottom: -3, width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: c.bg, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="camera" size={12} color={c.bg} />
                </View>
              </View>
            </Pressable>
            <View style={{ gap: 6, alignItems: "flex-start" }}>
              <Button small icon="camera" label="take a photo" onPress={() => pick(true)} />
              <T size={12.5} weight="bold" color={c.muted2} style={{ textDecorationLine: "underline" }} onPress={() => pick(false)}>or choose from library</T>
            </View>
          </Row>
          <Field label="the name people know you by" value={name} onChangeText={setName} placeholder="first and last name" autoCapitalize="words" textContentType="name" maxLength={60} />
          {/* say plainly who sees what, at the moment they type it */}
          <View style={{ marginTop: -8, padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 8 }}>
            <Row gap={10}>
              <Icon name="people" size={15} color={c.muted2} />
              <T size={13} color={c.muted2} style={{ flex: 1 }}>friends see <T size={13} weight="bold" asis>{name.trim().split(/\s+/).length >= 2 ? name.trim() : "your full name"}</T></T>
            </Row>
            <Row gap={10}>
              <Icon name="eye" size={15} color={c.muted2} />
              <T size={13} color={c.muted2} style={{ flex: 1 }}>everyone else at your school sees <T size={13} weight="bold" asis>{name.trim().split(/\s+/).length >= 2 ? shortName(name) : "first name and last initial"}</T>, with your photo and class year</T>
            </Row>
            <T size={12} color={c.muted2}>only students at your school are on rally. use your real name: it can be changed once every 60 days.</T>
          </View>
          <T size={13} weight="bold" color={c.muted2}>class of</T>
          <Row gap={8}>
            {YEARS().map((y) => (
              <Pressable key={y} onPress={() => setYear(y)} style={{ flex: 1, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: year === y ? c.ink : c.card, borderWidth: 1, borderColor: year === y ? c.ink : c.line }}>
                <T size={15} weight="black" color={year === y ? c.bg : c.ink}>'{String(y).slice(2)}</T>
              </Pressable>
            ))}
          </Row>
          <Field value={major} onChangeText={setMajor} placeholder="major · optional" />
        </View>
      )}

      {step === 1 && (
        <View style={{ gap: 12 }}>
          <T size={28} weight="display">find your people</T>
          {(sugg.data ?? []).map((p: any) => (
            <Row key={p.id}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={44} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="bold" asis>{p.full_name}</T>
                <T size={12.5} color={c.muted2}>{p.class_year ? `class of '${String(p.class_year).slice(2)}` : "on rally"}</T>
              </View>
              <Button small kind={added[p.id] ? "ink" : "outline"} label={added[p.id] ? "added" : "add"} onPress={() => setAdded({ ...added, [p.id]: !added[p.id] })} />
            </Row>
          ))}
          {!sugg.data?.length ? <T size={14} color={c.muted2}>you're early · invite friends from your profile once you're in</T> : null}
          <View style={{ gap: 6, marginTop: 4 }}>
            <T size={13} weight="bold" color={c.muted2}>your number, so friends who have it saved can find you</T>
            <Field value={phone} onChangeText={setPhone} placeholder="(518) 555-0123" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
            <T size={12} color={c.muted2}>optional. it's never shown, and rally keeps a scrambled code, not the number.</T>
          </View>
          {addedAny && !photo ? (
            <Pressable onPress={() => pick(true)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              <Avatar name={name} size={36} />
              <T size={13} weight="bold" style={{ flex: 1 }}>add a photo so friends recognize you</T>
              <View style={{ paddingHorizontal: 12, height: 32, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center" }}><T size={12.5} weight="black" color={c.bg}>add</T></View>
            </Pressable>
          ) : null}
        </View>
      )}

      {step === 2 && (
        <View style={{ gap: 12 }}>
          <T size={28} weight="display">what are you into?</T>
          <T size={14} color={c.muted2}>{orgs.data?.length ? "join a few orgs to start · you can leave anytime" : "no orgs here yet · you can start the first one from campus"}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(orgs.data ?? []).slice(0, 24).map((o) => (
              <Pressable key={o.id} onPress={() => setJoined({ ...joined, [o.id]: !joined[o.id] })} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingLeft: 4, paddingRight: 12, borderRadius: rad.md, borderWidth: 1, borderColor: joined[o.id] ? c.ink : c.line, backgroundColor: joined[o.id] ? c.ink : c.card }}>
                <Avatar name={o.name} path={o.logo_path} id={o.id} size={30} square />
                <T size={13.5} weight="bold" asis color={joined[o.id] ? c.bg : c.ink}>{o.name}</T>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {step === 4 && (
        <View style={{ gap: 12 }}>
          <T size={28} weight="display">don't miss the good stuff</T>
          <T size={14} color={c.muted2}>we only ping you for things that are yours. you can pick exactly which kinds in settings.</T>
          <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, gap: 8 }}>
            <Row><Icon name="chat" color={c.rose} /><T size={14} weight="bold">messages and replies</T></Row>
            <Row><Icon name="dollar" color={c.rose} /><T size={14} weight="bold">someone claims or finishes your task</T></Row>
            <Row><Icon name="cal" color={c.rose} /><T size={14} weight="bold">changes to events you saved</T></Row>
          </View>
        </View>
      )}

      {step === 3 && (
        <View style={{ gap: 12 }}>
          <T size={28} weight="display">see what's around you</T>
          <T size={14} color={c.muted2}>rally shows what's happening near you, and shows your friends where you are on campus. here is exactly who sees what.</T>
          <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, gap: 10 }}>
            <Row style={{ alignItems: "flex-start" }}><Icon name="people" color={c.rose} /><View style={{ flex: 1 }}><T size={14} weight="bold">only people you add as friends see where you are</T><T size={12.5} color={c.muted2}>never strangers, orgs or your school. friends see you only with location set to "always".</T></View></Row>
            <Row style={{ alignItems: "flex-start" }}><Icon name="eye" color={c.rose} /><View style={{ flex: 1 }}><T size={14} weight="bold">hide whenever you want</T><T size={12.5} color={c.muted2}>settings → location: everyone, a few groups, or nobody.</T></View></Row>
            <Row style={{ alignItems: "flex-start" }}><Icon name="chat" color={c.rose} /><View style={{ flex: 1 }}><T size={14} weight="bold">messages from strangers wait in requests</T><T size={12.5} color={c.muted2}>friends and people in your orgs reach you directly. anyone else gets three messages, and you only see them if you open it.</T></View></Row>
          </View>
        </View>
      )}

      {step === 5 && (
        <View style={{ gap: 12 }}>
          <T size={28} weight="display">leave your mark</T>
          <T size={14} color={c.muted2}>everyone at your school adds one small mark to the wall when they join. pick one in a tap, or draw your own.</T>
          <MarkMaker week={null} label="add it and go to rally" onDone={finish} />
          <T size={13} weight="bold" color={c.muted2} center onPress={finish}>skip for now</T>
          <T size={12} color={c.muted2} center>you can add or change it later from settings.</T>
        </View>
      )}

      {step === 5 ? null : <Button label={step === 4 ? "turn on notifications" : step === 3 ? "turn on location" : step === 1 && !addedAny ? "skip" : step === 2 && !Object.values(joined).some(Boolean) ? "skip" : "continue"} onPress={next} loading={busy} disabled={!canNext} />}
      {step === 3 ? <T size={13} weight="bold" color={c.muted2} center onPress={() => setStep(4)}>not now</T> : null}
      {step === 4 ? <T size={13} weight="bold" color={c.muted2} center onPress={() => setStep(5)}>not now</T> : null}
    </Screen>
  );
}
