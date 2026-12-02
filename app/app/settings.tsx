import { igHandle } from "@/components/Instagram";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ChipPick, HometownField, MAJORS, PRONOUNS, SuggestField } from "@/components/Suggest";
import { useEffect, useState } from "react";
import { Alert, Pressable, Share, Switch, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Card, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { stopSharing } from "@/lib/location";
import { friendlyError, uploadImage } from "@/lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setThemePref, useColors, useThemePref } from "@/lib/theme";

const INTERESTS = ["music", "film", "gaming", "climbing", "running", "lifting", "hiking", "skiing", "soccer", "basketball", "hockey", "cooking", "coffee", "art", "photography", "coding", "robotics", "startups", "research", "reading", "theater", "dance", "volunteering", "board games"];

const NOTIFY: [string, string, string][] = [
  ["message", "messages", "new chats and replies"],
  ["friend", "friends", "requests and when someone accepts"],
  ["event_update", "event updates", "changes to events you saved"],
  ["comment", "comments", "on your events and posts"],
  ["org_invite", "org invites", "when an org invites you"],
  ["election", "elections", "when your org opens a vote"],
  ["rush", "rush", "invitations and bids"],
];

function RowLink({ title, sub, onPress, danger }: { title: string; sub?: string; onPress: () => void; danger?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
      <View style={{ flex: 1 }}><T size={15} weight="bold" color={danger ? c.danger : c.ink}>{title}</T>{sub ? <T size={12.5} color={c.muted2} asis>{sub}</T> : null}</View>
      <Icon name="chevron" size={14} color={c.muted} />
    </Pressable>
  );
}

export default function Settings() {
  const c = useColors();
  const themePref = useThemePref();
  const [mutedList, setMutedList] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem("rally.muted").then((v) => v && setMutedList(JSON.parse(v))).catch(() => {}); }, []);
  const toast = useToast();
  const qc = useQueryClient();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const me = useMe();
  const [editOpen, setEditOpen] = useState(edit === "1");
  const [likesOpen, setLikesOpen] = useState(false);
  const likes = useQuery({ queryKey: ["myInterests"], queryFn: () => api.myInterests(true), enabled: likesOpen });
  const [nameOpen, setNameOpen] = useState(false);
  const [altOpen, setAltOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [nameDraft, setNameDraft] = useState("");
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [intOpen, setIntOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [privOpen, setPrivOpen] = useState(false);
  const [blocksOpen, setBlocksOpen] = useState(false);
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: api.myBlocks });
  const home = useQuery({ queryKey: ["homes"], queryFn: api.homes, enabled: editOpen });
  const admin = useIsAdmin();
  useEffect(() => { if (me.data) { setDraft({ bio: me.data.bio ?? "", major: me.data.major ?? "", pronouns: me.data.pronouns ?? "", hometown: me.data.hometown ?? "", dorm: me.data.dorm ?? "", instagram: (me.data as any).instagram ?? "" }); setNameDraft(me.data.full_name); setAlt(me.data.personal_email ?? ""); } }, [me.data]);
  if (!me.data) return <Screen title="settings"><Loading /></Screen>;
  const p = me.data;
  const refresh = () => qc.invalidateQueries({ queryKey: ["me"] });
  const daysLeft = p.name_changed_at ? Math.ceil((new Date(p.name_changed_at).getTime() + 60 * 864e5 - Date.now()) / 864e5) : 0;

  const save = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(true);
    try { await fn(); await refresh(); toast(ok); after?.(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen title="settings">
      <View style={{ gap: 10 }}>
        <RowLink title="edit profile" sub="photo, bio, major, pronouns" onPress={() => setEditOpen(true)} />
        <RowLink title="your name" sub={p.full_name} onPress={() => setNameOpen(true)} />
        <RowLink title="verification" sub={p.verified ? "verified · you have the check" : "not yet · id and a selfie, about 30 seconds"} onPress={() => router.push("/verify")} />
        <RowLink title="interests" sub={p.interests?.length ? p.interests.join(" · ") : "pick a few so people know what you're into"} onPress={() => setIntOpen(true)} />
        <RowLink title="after you graduate" sub={p.personal_email ?? "your school email shuts off after graduation"} onPress={() => setAltOpen(true)} />
      </View>

      <T size={13} weight="black" color={c.muted2}>location</T>
      <Segmented options={[["friends", "friends"], ["groups", "groups only"], ["off", "hidden"]]} value={p.location_mode} onChange={(v) => save(async () => { await api.updateMe({ location_mode: v }); if (v === "off") await stopSharing(); }, v === "off" ? "you're hidden" : "saved")} />

      {p.location_mode === "groups" ? <View style={{ gap: 10 }}><RowLink title="location groups" sub="choose who can see where you are" onPress={() => router.push("/location-groups")} /></View> : null}

      <View style={{ gap: 10 }}>
        {admin.data ? <RowLink title="admin" sub="reports, orgs, news, school waitlists and usage" onPress={() => router.push("/admin")} /> : null}
        <RowLink title="notifications" sub="choose what you hear about" onPress={() => setNotifOpen(true)} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingLeft: 16, paddingRight: 10, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <T size={15} weight="bold" style={{ flex: 1 }}>appearance</T>
          <View style={{ flexDirection: "row", padding: 3, borderRadius: 16, backgroundColor: c.soft }}>
            {(["system", "light", "dark"] as const).map((k) => (
              <Pressable key={k} accessibilityLabel={`Theme ${k}`} accessibilityState={{ selected: themePref === k }} onPress={() => setThemePref(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: themePref === k ? c.card : "transparent" }}><T size={13} weight="bold" color={themePref === k ? c.ink : c.muted2}>{k === "system" ? "auto" : k}</T></Pressable>
            ))}
          </View>
        </View>
        {Object.keys(mutedList).length ? <RowLink title="muted in your feed" sub={Object.values(mutedList).join(", ") + " · tap to unmute all"} onPress={() => { AsyncStorage.removeItem("rally.muted").catch(() => {}); setMutedList({}); toast("unmuted · they'll show in your feed again"); }} /> : null}
        <RowLink title="what people see" sub="keep parts of your profile to friends" onPress={() => setPrivOpen(true)} />
        <RowLink title="invite friends" sub="rally is better with your people on it" onPress={() => Share.share({ message: `join me on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}` }).catch(() => {})} />
        <RowLink title="your year on rally" sub="events, tasks and people, wrapped up" onPress={() => router.push("/wrapped")} />
        <RowLink title="campus guide" sub="answer questions from visitors and admitted students" onPress={() => router.push("/guide")} />
        <RowLink title="blocked people" sub={(blocks.data ?? []).length ? `${blocks.data!.length} blocked` : "nobody"} onPress={() => setBlocksOpen(true)} />
        <RowLink title="what rally thinks you like" sub="built from what you do here · only you can see it" onPress={() => setLikesOpen(true)} />
        <RowLink title="privacy policy" onPress={() => router.push("/privacy")} />
        <RowLink title="terms" onPress={() => router.push("/terms")} />
        <RowLink title="help & support" onPress={() => router.push("/support")} />
      </View>
      <View style={{ gap: 10 }}>
        <RowLink title="sign out" onPress={() => api.signOut()} />
        <RowLink danger title="delete account" sub="removes your profile, posts and chats" onPress={() => Alert.alert("delete your account?", "this can't be undone.", [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: () => api.deleteAccount().catch((e) => toast(friendlyError(e))) }])} />
      </View>

      <Sheet open={likesOpen} onClose={() => setLikesOpen(false)} title="what rally thinks you like" sub="used to pick what shows up first for you">
        {!likes.data ? <T size={14} color={c.muted2}>working it out…</T> : (
          <>
            {likes.data.categories.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {likes.data.categories.map((k) => <View key={k.name} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: c.soft }}><T size={13} weight="bold">{k.name}</T></View>)}
              </View>
            ) : <T size={14} color={c.muted2}>nothing yet. join an org or save a few events and this fills in.</T>}
            {likes.data.terms.length ? <T size={13.5} color={c.muted2} asis>you've searched for: {likes.data.terms.map((t) => t.q).join(", ")}</T> : null}
            <T size={12.5} color={c.muted2}>this comes from the orgs you're in, events you save or go to, interests on your profile and your searches. it isn't shown to other students or sold.</T>
          </>
        )}
      </Sheet>
      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="edit profile">
        <Row>
          <Avatar name={p.full_name} path={p.avatar_path} size={64} />
          <View style={{ gap: 6 }}>
            <Button small label="change photo" onPress={async () => {
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
              if (!r.canceled) save(async () => api.updateMe({ avatar_path: await uploadImage("avatars", r.assets[0].uri) }), "profile photo updated");
            }} />
            {p.avatar_path ? <T size={13} weight="bold" color={c.muted2} onPress={() => save(() => api.updateMe({ avatar_path: null }), "photo removed · showing your initials")}>remove photo</T> : null}
          </View>
        </Row>
        <Field label="bio" value={draft.bio} onChangeText={(v) => setDraft({ ...draft, bio: v.slice(0, 150) })} multiline />
        <SuggestField label="major" value={draft.major} onChange={(v) => setDraft({ ...draft, major: v.slice(0, 60) })} options={MAJORS} placeholder="start typing · e.g. business analytics" />
        <ChipPick label="pronouns" value={draft.pronouns} onChange={(v) => setDraft({ ...draft, pronouns: v })} options={PRONOUNS} />
        <HometownField value={draft.hometown} onChange={(v) => setDraft({ ...draft, hometown: v })} />
        {/* where you live is your hall space, not a free-text field: off campus counts, and only your hall sees it */}
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>where you live</T>
          <Pressable onPress={() => { setEditOpen(false); router.push("/home-space"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.press : c.card })}>
            <Icon name="home" size={16} color={c.muted2} />
            <T size={15} weight="semi" asis style={{ flex: 1 }}>{home.data?.mine ? home.data.mine.name + (home.data.mine.area ? " · " + home.data.mine.area : "") : "pick your hall or off campus"}</T>
            <Icon name="chevron" size={13} color={c.muted} />
          </Pressable>
          <T size={12} color={c.muted2}>only people who live there see it. it isn't on your profile.</T>
        </View>
        <Field label="instagram" value={draft.instagram} onChangeText={(v) => setDraft({ ...draft, instagram: v })} autoCapitalize="none" autoCorrect={false} placeholder="@yourhandle" />
        <Button label="save" loading={busy} onPress={() => { if ((draft.instagram ?? "").trim() && !igHandle(draft.instagram)) { toast("that doesn't look like an instagram handle"); return; } save(() => api.updateMe({ bio: draft.bio || null, major: draft.major || null, pronouns: draft.pronouns || null, hometown: draft.hometown || null, instagram: igHandle(draft.instagram) }), "profile saved", () => setEditOpen(false)); }} />
      </Sheet>

      <Sheet open={privOpen} onClose={() => setPrivOpen(false)} title="what people see" sub="switched on means everyone at your school sees it. off keeps it to friends.">
        {([["major", "major"], ["hometown", "where you're from"], ["interests", "interests"], ["orgs", "orgs you're in"]] as const).map(([k, label]) => {
          const priv = ((p as any).privacy ?? {}) as Record<string, boolean>;
          return (
            <Row key={k} style={{ minHeight: 46 }}>
              <T size={15} weight="bold" style={{ flex: 1 }}>{label}</T>
              <Switch accessibilityLabel={label} value={!priv[k]} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={(v) => save(() => api.updateMe({ privacy: { ...priv, [k]: !v } } as never), v ? "visible to everyone" : "friends only")} />
            </Row>
          );
        })}
        <Row style={{ minHeight: 46 }}>
          <View style={{ flex: 1 }}><T size={15} weight="bold">open to meeting people</T><T size={12.5} color={c.muted2}>shows you in a list others can browse and say hi from</T></View>
          <Switch accessibilityLabel="Open to meeting people" value={!!((p as any).privacy ?? {}).open} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={(v) => save(() => api.updateMe({ privacy: { ...((p as any).privacy ?? {}), open: v } } as never), v ? "you're on the list" : "you're off the list")} />
        </Row>
        <T size={12.5} color={c.muted2}>your name, photo, class year and verified check are always visible to students at your school.</T>
      </Sheet>
      <Sheet open={notifOpen} onClose={() => setNotifOpen(false)} title="notifications" sub="switch off what you don't want · mute a single chat from its bell">
        {NOTIFY.map(([kind, label, sub]) => {
          const on = !(p.muted_kinds ?? []).includes(kind);
          return (
            <Row key={kind} style={{ minHeight: 52 }}>
              <View style={{ flex: 1 }}><T size={15} weight="bold">{label}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
              <Switch accessibilityLabel={label} value={on} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={(v) => save(() => api.updateMe({ muted_kinds: v ? (p.muted_kinds ?? []).filter((k) => k !== kind) : [...(p.muted_kinds ?? []), kind] }), v ? "on" : "off")} />
            </Row>
          );
        })}
        <T size={12} color={c.muted2}>tasks, payments and safety notices always come through</T>
        <Button kind="soft" label="see your notifications" onPress={() => { setNotifOpen(false); router.push("/notifications"); }} />
      </Sheet>
      <Sheet open={blocksOpen} onClose={() => setBlocksOpen(false)} title="blocked people" sub="they can't see you or message you">
        {(blocks.data ?? []).map((b) => (
          <Row key={b.user_id}>
            <Avatar name={b.full_name} path={b.avatar_path} size={36} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{b.full_name}</T>
            <Button small kind="outline" label="unblock" onPress={async () => { try { await api.unblockUser(b.user_id); blocks.refetch(); toast("unblocked"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        ))}
        {!(blocks.data ?? []).length ? <T size={14} color={c.muted2}>you haven't blocked anyone</T> : null}
      </Sheet>
      <Sheet open={intOpen} onClose={() => setIntOpen(false)} title="interests" sub="up to 8 · shown on your profile">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {INTERESTS.map((x) => {
            const on = (p.interests ?? []).includes(x);
            return (
              <Pressable key={x} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => {
                const next = on ? p.interests.filter((i) => i !== x) : [...(p.interests ?? []), x];
                if (next.length > 8) { toast("that's 8 · remove one first"); return; }
                save(() => api.updateMe({ interests: next }), on ? "removed" : "added");
              }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}>
                <T size={13.5} weight="bold" color={on ? c.bg : c.ink}>{x}</T>
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <Sheet open={nameOpen} onClose={() => setNameOpen(false)} title="your name" sub="the name people know you by">
        <Field value={nameDraft} onChangeText={setNameDraft} placeholder="first and last name" autoCapitalize="words" />
        <T size={12} color={c.muted2}>{daysLeft > 0 ? `you can change it again in ${daysLeft} days` : p.verified ? "you can change it once every 60 days · changing it removes your check until you scan your id again" : "you can change it once every 60 days"}</T>
        <Button label="save" loading={busy} disabled={daysLeft > 0} onPress={() => save(() => api.setName(nameDraft), p.verified ? "name updated · scan your id to get the check back" : "name updated", () => setNameOpen(false))} />
      </Sheet>

      <Sheet open={altOpen} onClose={() => setAltOpen(false)} title="keep rally after you graduate" sub="your school email shuts off after graduation · add a personal one">
        <Field value={alt} onChangeText={setAlt} placeholder="you@gmail.com" autoCapitalize="none" keyboardType="email-address" />
        <T size={12} color={c.muted2}>your account moves to alumni when you graduate · we only use this to sign you in</T>
        <Button label="save" loading={busy} onPress={() => {
          if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(alt.trim())) { toast("that doesn't look like an email"); return; }
          if (/\.edu$/i.test(alt.trim())) { toast("use a personal email · your school one shuts off"); return; }
          save(() => api.updateMe({ personal_email: alt.trim().toLowerCase() }), "saved", () => setAltOpen(false));
        }} />
      </Sheet>
    </Screen>
  );
}
