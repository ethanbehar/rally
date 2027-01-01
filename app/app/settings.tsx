import { openFriends } from "@/lib/friendsPop";
import { useWide } from "@/lib/wide";
import { GooseRide } from "@/components/GooseRide";
// Settings, kept short: a handful of groups, each row something you'd actually come here for. Everything about
// you (photo, name, bio, where you live, the check) lives on one page, /account.
import { lineFor } from "@/lib/duck";
import { polished, pol } from "@/lib/frost";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SuggestSheet } from "@/components/SuggestSheet";
import { Pane, SideMenu } from "@/components/SideMenu";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { BringRallySheet } from "@/components/BringRally";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Field, Loading, Logo, Row, Screen, Segmented, Sheet, T, useToast, Toggle as Switch } from "@/components/ui";
import { useMe, useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { stopSharing } from "@/lib/location";
import { shortName } from "@/lib/names";
import { openOutside } from "@/lib/outside";
import { friendlyError } from "@/lib/supabase";
import { setThemePref, useColors, useThemePref, rad, fx } from "@/lib/theme";

// six switches that between them cover every notification rally sends
const NOTIFY: [string, string, string][] = [
  ["messages", "messages & mentions", "new chats, replies, mentions, asks and your turn in a game"],
  ["friends", "friends & plans", "requests, when someone accepts, and plans you're asked along to"],
  ["events", "events", "reminders, changes and comments on events you saved or host, and close friends going"],
  ["orgs", "your orgs", "invites, announcements, elections, dues and rush"],
  ["tasks", "tasks & money", "claims, reviews, payments and requests"],
  ["posts", "your posts", "upvotes as a running count: the first, then 5, 10, 25 and up, never one at a time"],
  ["fun", "daily drop & photo of the week", "the day's question, photo results, your drawings and quests"],
];
const DELETE_WORDS = "delete my account";
/** Policies and help live on the website; open them there, outside the app. */
const outside = openOutside;

type RowT = { icon?: IconName; thumb?: React.ReactNode; title: string; sub?: string; onPress: () => void; danger?: boolean; out?: boolean; plain?: boolean };
function Group({ label, rows }: { label?: string; rows: (RowT | null | false | undefined)[] }) {
  const c = useColors();
  const list = rows.filter(Boolean) as RowT[];
  if (!list.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {label ? <T size={12.5} weight="black" color={c.muted2} style={{ paddingHorizontal: 4 }}>{label}</T> : null}
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((r, i) => (
          <Pressable key={r.title} accessibilityRole="button" onPress={r.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            {r.plain ? null : r.thumb ?? <Icon name={r.icon ?? "chevron"} size={18} color={r.danger ? c.danger : c.ink} />}
            <View style={{ flex: 1, alignItems: r.plain ? "center" : undefined }}><T size={15} weight="bold" color={r.danger ? c.danger : c.ink}>{r.title}</T>{r.sub ? <T size={12.5} color={c.muted2} asis lines={1}>{r.sub}</T> : null}</View>
            {r.plain ? null : <Icon name={r.out ? "external" : "chevron"} size={r.out ? 14 : 13} color={c.muted} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function Settings() {
  const c = useColors();
  const themePref = useThemePref();
  const toast = useToast();
  const qc = useQueryClient();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const me = useMe();
  const roleQ = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const adminQ = useIsAdmin();
  // either check is enough to show the team's way in (one failing never hides it)
  const raw = roleQ.data ?? (adminQ.data ? "admin" : null);
  // on the team but not past the second step this session: the button still shows, and opens the code screen
  const needsCode = raw === "admin_2fa" || raw === "mod_2fa";
  const role = { data: raw === "admin_2fa" ? "admin" : raw === "mod_2fa" ? "mod" : raw };
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: api.myBlocks });
  const wide = useWide();
  const [picked, setOpen] = useState<"" | "notif" | "privacy" | "look" | "hidden" | "delete" | "out">("");
  const [bring, setBring] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  // tap the goose at the bottom: it flies across the screen, then tells you about itself
  const { width } = useWindowDimensions();
  const wing = useRef(new Animated.Value(0)).current;
  const [flying, setFlying] = useState(false);
  const [lore, setLore] = useState(false);
  const fly = () => { if (flying) return; setFlying(true); wing.setValue(0); Animated.timing(wing, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start(() => { setFlying(false); setLore(true); }); };
  // posts you hid and people or orgs you muted are kept on this phone
  const [muted, setMuted] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  useEffect(() => {
    AsyncStorage.getItem("rally.muted").then((v) => v && setMuted(JSON.parse(v))).catch(() => {});
    AsyncStorage.getItem("rally.hidden").then((v) => v && setHidden(JSON.parse(v))).catch(() => {});
  }, []);
  if (edit === "1") return <Redirect href="/account" />;
  if (!me.data) return <Screen title="settings"><Loading /></Screen>;
  const p = me.data;
  const priv = ((p).privacy ?? {}) as Record<string, boolean>;
  const refresh = () => qc.invalidateQueries({ queryKey: ["me"] });
  const save = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); await refresh(); toast(ok); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const open = picked || (wide ? "notif" : "");   // on a computer one section is always showing beside the menu
  const close = () => setOpen("");
  const nHidden = Object.keys(hidden).length, nMuted = Object.keys(muted).length, nBlocked = (blocks.data ?? []).length;
  const whereSub = p.location_mode === "off" ? "hidden from everyone" : p.location_mode === "groups" ? "only the groups you picked" : "your friends";
  const toggle = (label: string, sub: string | null, value: boolean, onChange: (v: boolean) => void) => (
    <Row key={label} style={{ minHeight: 50 }}>
      <View style={{ flex: 1 }}><T size={15} weight="bold">{label}</T>{sub ? <T size={12.5} color={c.muted2}>{sub}</T> : null}</View>
      <Switch accessibilityLabel={label} disabled={busy} value={value} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={onChange} />
    </Row>
  );

  const duck = (
      // the bottom of the page. the duck is worth a tap
      <Pressable accessibilityLabel="The duck" onPress={fly} style={{ alignSelf: "center", alignItems: "center", gap: 4, paddingVertical: 10 }}>
        <Logo height={30} />
        <T size={11.5} color={c.muted}>made by students, for students, and one duck</T>
      </Pressable>
  );
  const panes = (
    <>
      <Pane open={open === "look"} onClose={close} title="appearance">
        <T size={13} weight="bold" color={c.muted2}>light or dark</T>
        <Segmented options={[["system", "match my phone"], ["light", "light"], ["dark", "night"]]} value={themePref} onChange={(k) => setThemePref(k)} />
        <T size={12.5} color={c.muted2}>night mode is easier on your eyes after dark. "match my phone" switches with your phone's own setting.</T>
      </Pane>


      <Pane open={open === "privacy"} onClose={close} title="privacy and location" max="88%">
        <T size={13} weight="black" color={c.muted2}>who sees where you are</T>
        <Segmented options={[["friends", "friends"], ["groups", "groups only"], ["off", "hidden"]]} value={p.location_mode} onChange={(v) => save(async () => { await api.updateMe({ location_mode: v }); if (v === "off") await stopSharing(); }, v === "off" ? "you're hidden" : "saved")} />
        <T size={12.5} color={c.muted2}>{p.location_mode === "off" ? "nobody sees where you are. you won't see friends on the map either." : p.location_mode === "groups" ? "only people in the groups you choose see you." : "everyone you've added as a friend sees you. never strangers, orgs or the school."}</T>
        <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 4 }}>
          <T size={13} weight="bold">always visible to students at your school</T>
          <T size={12.5} color={c.muted2} asis>your photo, class year and the verified check. your name shows as {shortName(p.full_name)} to people who aren't your friends, and in full to friends.</T>
        </View>
        <T size={13} weight="black" color={c.muted2}>on your profile · off keeps it to friends</T>
        {([["major", "major"], ["hometown", "where you're from"], ["interests", "interests"], ["orgs", "orgs you're in"]] as const).map(([k, label]) =>
          toggle(label, null, !priv[k], (v) => save(() => api.updateMe({ privacy: { ...priv, [k]: !v } } as never), v ? "visible to everyone" : "friends only")))}
        {toggle("open to meeting people", "puts you in a list others can browse and say hi from", !!priv.open, (v) => save(() => api.updateMe({ privacy: { ...priv, open: v } } as never), v ? "you're on the list" : "you're off the list"))}
        <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 4 }}>
          <T size={13} weight="bold">who can message you</T>
          <T size={12.5} color={c.muted2}>strangers land in requests.</T>
        </View>
        <Group rows={[
          { icon: "close", title: "blocked people", sub: nBlocked ? `${nBlocked} blocked` : "nobody", onPress: () => setOpen("hidden") },
          { icon: "eyeoff", title: "hidden and muted", sub: nHidden || nMuted ? [nMuted ? `${nMuted} muted` : "", nHidden ? `${nHidden} hidden posts` : ""].filter(Boolean).join(" · ") : "nothing", onPress: () => setOpen("hidden") },
          { icon: "people", title: "close friends and groups", sub: "who's in each, and which ones see you", onPress: () => { close(); router.push("/location-groups"); } },
          { icon: "addfriend", title: "friends and requests", onPress: () => { close(); openFriends(); } },
        ]} />
      </Pane>

      <Pane open={open === "hidden"} onClose={() => setOpen("privacy")} title="blocked, muted and hidden" max="88%">
        <T size={13} weight="black" color={c.muted2}>blocked · they can't see you or message you</T>
        {(blocks.data ?? []).map((b) => (
          <Row key={b.user_id}>
            <Avatar name={b.full_name} path={b.avatar_path} size={36} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{b.full_name}</T>
            <Button small kind="outline" label="unblock" onPress={async () => { try { await api.unblockUser(b.user_id); blocks.refetch(); toast("unblocked"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        ))}
        {!nBlocked ? <T size={14} color={c.muted2}>you haven't blocked anyone</T> : null}
        <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>muted · people and orgs left out of your feed</T>
        {Object.entries(muted).map(([k, name]) => (
          <Row key={k}>
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{name}</T>
            <Button small kind="outline" label="unmute" onPress={() => { const next = { ...muted }; delete next[k]; setMuted(next); AsyncStorage.setItem("rally.muted", JSON.stringify(next)).catch(() => {}); qc.invalidateQueries({ queryKey: ["feed"] }); toast(`${name} is back in your feed`); }} />
          </Row>
        ))}
        {!nMuted ? <T size={14} color={c.muted2}>nobody. mute someone from the three dots on their post.</T> : null}
        <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>hidden posts</T>
        {nHidden ? (
          <Row>
            <T size={15} weight="bold" style={{ flex: 1 }}>{nHidden} {nHidden === 1 ? "post" : "posts"} hidden from your feed</T>
            <Button small kind="outline" label="show again" onPress={() => { setHidden({}); AsyncStorage.removeItem("rally.hidden").catch(() => {}); qc.invalidateQueries({ queryKey: ["feed"] }); toast("they're back in your feed"); }} />
          </Row>
        ) : <T size={14} color={c.muted2}>none. hide a post from its three dots.</T>}
        <T size={12} color={c.muted2}>muted and hidden are kept on this phone, so they don't follow you to another one.</T>
      </Pane>

      <Pane open={open === "notif"} onClose={close} title="notifications" sub="switch off what you don't want · mute a single chat from its bell">
        {NOTIFY.map(([kind, label, sub]) => toggle(label, sub, !(p.muted_kinds ?? []).includes(kind), (v) => save(() => api.updateMe({ muted_kinds: v ? (p.muted_kinds ?? []).filter((k) => k !== kind) : [...(p.muted_kinds ?? []), kind] }), v ? "on" : lineFor("notificationsOff"))))}
        <T size={12} color={c.muted2}>account and safety notices always come through</T>
      </Pane>

      <Pane open={open === "out"} onClose={close} title="sign out">
        <Button label="sign out here" onPress={() => { close(); toast(lineFor("leaving")); setTimeout(() => { void api.signOut(); }, 900); }} />
        <Button kind="soft" label="sign out on every phone and computer" onPress={() => { close(); toast("signing out everywhere · sign back in with a new code"); setTimeout(() => { void api.signOutEverywhere(); }, 900); }} />
      </Pane>

      <Pane open={open === "delete"} onClose={close} title="delete your account" sub="this removes your profile, posts, chats and friends for good. it can't be undone.">
        {role.data ? <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.pink }}><T size={13.5} weight="bold" color={c.pinkInk}>you're {role.data === "admin" ? "an admin" : "a campus mod"}. another admin has to take that off your account before it can be deleted.</T></View> : (
          <>
            <T size={13.5} color={c.muted2}>cash out first: money left in your balance is lost. want a copy of your things? download your data before you go.</T>
            <Field label={`type "${DELETE_WORDS}" to confirm`} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} placeholder={DELETE_WORDS} />
            <Button kind="danger" label="delete my account for good" loading={busy} disabled={typed.trim().toLowerCase() !== DELETE_WORDS} onPress={async () => { setBusy(true); try { await api.deleteAccount(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
          </>
        )}
        <Button kind="soft" label="keep my account" onPress={close} />
      </Pane>
    </>
  );
  return (
    <Screen title={wide ? undefined : "settings"} width={wide ? 0 : undefined} scroll={!wide}>
      {wide ? (
        <SideMenu title="settings" on={open === "hidden" ? "privacy" : open} max={620} foot={<View style={{ paddingTop: 14, gap: 10 }}>
          <Row gap={14} style={{ paddingHorizontal: 10 }}>{([["support", "/support"], ["privacy", "/privacy"], ["terms", "/terms"]] as const).map(([label, to]) => <T key={label} size={13} weight="bold" color={c.muted2} onPress={() => outside(to)}>{label}</T>)}</Row>
          {duck}
        </View>}
          groups={[
            ...(role.data ? [{ items: [
              { key: "admin", label: role.data === "admin" ? "admin" : "campus mod", icon: "shield" as const, out: true, onPress: () => router.push("/admin") },
              ...(role.data === "admin" && !needsCode ? [{ key: "mod", label: "mod view", icon: "eye" as const, out: true, onPress: () => router.push("/admin?as=mod" as never) }, { key: "wrapped", label: "your semester", icon: "rocket" as const, out: true, onPress: () => router.push("/wrapped" as never) }] : []),
            ] }] : []),
            { label: "settings", items: [
              { key: "notif", label: "notifications", icon: "bell", onPress: () => setOpen("notif") },
              { key: "privacy", label: "privacy", icon: "eye", onPress: () => setOpen("privacy") },
              { key: "look", label: "appearance", icon: "smile", onPress: () => setOpen("look") },
            ] },
            { label: "yours", items: [
              { key: "book", label: "creator page", icon: "cal", out: true, onPress: () => router.push("/creator" as never) },
              { key: "money", label: "money", icon: "dollar", out: true, onPress: () => router.push("/money") },
              { key: "history", label: "history", icon: "clock", out: true, onPress: () => router.push("/history") },
            ] },
            { label: "rally", items: [
              { key: "invite", label: "invite friends", icon: "send", onPress: () => setBring(true) },
              { key: "bug", label: "send feedback", icon: "flag", onPress: () => setSuggest(true) },
            ] },
            { items: [
              { key: "out", label: "sign out", icon: "signout" as const, onPress: () => setOpen("out") },
              { key: "delete", label: "delete account", icon: "trash" as const, danger: true, onPress: () => { setTyped(""); setOpen("delete"); } },
            ] },
          ]}>{panes}</SideMenu>
      ) : <>
      {/* the team's way in sits first and looks different, so it's never mistaken for an ordinary setting */}
      {role.data ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/admin")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 16, borderRadius: rad.lg, ...pol(c, pressed ? fx.inkDeep : c.ink)})}>
          <Icon name="shield" size={20} color={c.bg} />
          <View style={{ flex: 1 }}><T size={15.5} weight="black" color={c.bg}>{role.data === "admin" ? "admin" : "campus mod"}</T><T size={12.5} color={c.bg} style={{ opacity: 0.75 }}>{needsCode ? "enter your two-step code to open" : role.data === "admin" ? "reports, orgs, news, schools, the team and usage" : "reports, orgs, photo of the week and numbers for your school"}</T></View>
          <Icon name="chevron" size={13} color={c.bg} />
        </Pressable>
      ) : null}
      {role.data === "admin" && !needsCode ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/admin?as=mod" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", height: 32, paddingHorizontal: 12, marginTop: -6, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="eye" size={14} color={c.muted2} /><T size={12.5} weight="bold" color={c.muted2}>see the campus mod view</T>
        </Pressable>
      ) : null}
      {/* the semester recap is off for everyone for now (Dec 12); admins can still open it from here to see it */}
      {role.data === "admin" ? <Group label="mods only" rows={[{ thumb: <View pointerEvents="none" style={{ width: 22, alignItems: "center" }}><GooseRide ride="rocket" height={22} play={false} /></View>, title: "your semester on rally", sub: "admin preview · where you went, who with, what you joined", onPress: () => router.push("/wrapped") }]} /> : null}


      <Group rows={[
        { icon: "bell", title: "notifications", sub: (p.muted_kinds ?? []).length ? `${(p.muted_kinds ?? []).length} switched off` : "everything on", onPress: () => setOpen("notif") },
        { icon: "eye", title: "privacy and location", sub: `who sees where you are: ${whereSub}`, onPress: () => setOpen("privacy") },
        { icon: "smile", title: "appearance", sub: themePref === "system" ? "matches your phone" : themePref + " mode", onPress: () => setOpen("look") },
      ]} />

      <Group label="yours" rows={[
        { icon: "cal", title: "my creator page", sub: "music, photos, art: a page people can follow", onPress: () => router.push("/creator" as never) },
        { icon: "dollar", title: "your money", sub: "rally balance, cashing out, your bank and cards", onPress: () => router.push("/money") },
        { icon: "clock", title: "history", sub: "what you've done, and your data", onPress: () => router.push("/history") },
      ]} />

      <Group label="rally" rows={[
        { icon: "send", title: "invite friends", sub: "at your school, or bring rally to theirs", onPress: () => setBring(true) },
        { icon: "flag", title: "report a bug or suggest something", sub: "for the app. wishes for campus go on the campus wishlist", onPress: () => setSuggest(true) },
      ]} />
      <Row gap={8} style={{ marginTop: -4 }}>
        {([["support", "/support"], ["privacy", "/privacy"], ["terms", "/terms"]] as const).map(([label, to]) => (
          <Pressable key={label} accessibilityRole="link" onPress={() => outside(to)} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.card })}><T size={15} weight="bold">{label}</T></Pressable>
        ))}
      </Row>

      <Group rows={[
        { title: "sign out", plain: true, onPress: () => setOpen("out") },
        { title: "delete account", plain: true, danger: true, onPress: () => { setTyped(""); setOpen("delete"); } },
      ]} />

      {duck}
      </>}
      {flying ? (
        <Modal transparent visible animationType="none">
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: "38%", left: 0, transform: [
            { translateX: wing.interpolate({ inputRange: [0, 1], outputRange: [-140, width + 40] }) },
            { translateY: wing.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [40, -30, 10, -40, -90] }) },
            { rotate: wing.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-8deg", "6deg", "-14deg"] }) }] }}>
            <Logo height={110} />
          </Animated.View>
        </Modal>
      ) : null}
      <Sheet open={lore} onClose={() => setLore(false)} title="the legend of the duck">
        <View style={{ alignItems: "center" }}><Logo height={84} /></View>
        {[
          "nobody enrolled the duck. it turned up at a club fair in troy, ate a flyer, and has been at every event since.",
          "it has never once missed free food. it knows before the email goes out.",
          "the scandal: one friday it was seen at two schools' parties on the same night, 150 miles apart. witnesses on both campuses are certain. the duck has declined to comment.",
          "it holds no office, pays no dues, and is on every guest list.",
          "if you see it at an event, you're in the right place.",
        ].map((l) => <T key={l} size={14.5} style={{ lineHeight: 21 }}>{l}</T>)}
        <T size={12.5} weight="bold" color={c.roseInk} onPress={() => { setLore(false); outside("/about"); }}>the real story of who made rally ›</T>
      </Sheet>

      <BringRallySheet open={bring} onClose={() => setBring(false)} />

      {wide ? null : panes}
      <SuggestSheet open={suggest} onClose={() => setSuggest(false)} start="bug" only={["bug", "app"]} />
    </Screen>
  );
}
