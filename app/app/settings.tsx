import { AccountInfo } from "@/components/AccountInfo";
import { SignOutSheet } from "@/components/SignOut";
import { openFriends } from "@/lib/friendsPop";
import { useWide } from "@/lib/wide";
import { GooseRide } from "@/components/GooseRide";
// Settings, kept short: a handful of groups, each row something you'd actually come here for. Everything about
// you (photo, name, bio, where you live, the check) lives on one page, /account.
import { lineFor } from "@/lib/duck";
import { polished, pol } from "@/lib/frost";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SuggestSheet } from "@/components/SuggestSheet";
import { MenuTitle, Pane, SideMenu } from "@/components/SideMenu";
import { settingsGroups } from "@/components/SettingsMenu";
import SettingsHost from "@/components/SettingsHost";
import { useSpot } from "@/lib/settingsHost";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { BringRallySheet } from "@/components/BringRally";
import { Icon, type IconName } from "@/components/Icon";
import { Embedded, Avatar, Button, Field, Loading, Logo, Row, Screen, Segmented, Sheet, T, useToast, Toggle as Switch } from "@/components/ui";
import { useMe, useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { stopSharing } from "@/lib/location";
import { shortName } from "@/lib/names";
import { openOutside } from "@/lib/outside";
import { friendlyError } from "@/lib/supabase";
import { setThemePref, useColors, useThemePref, rad, fx } from "@/lib/theme";

// six switches that between them cover every notification rally sends
const NOTIFY: [string, string][] = [
  ["messages", "messages & mentions"],
  ["friends", "friends & plans"],
  ["events", "events"],
  ["orgs", "your orgs"],
  ["tasks", "tasks & money"],
  ["posts", "your posts"],
  ["fun", "daily drop & photo of the week"],
];
/** Policies and help live on the website; open them there, outside the app. */
const outside = openOutside;

type RowT = { icon?: IconName; thumb?: React.ReactNode; title: string; /** what it's set to, at the right */ now?: string; onPress: () => void; danger?: boolean; out?: boolean; plain?: boolean };
function Group({ label, rows }: { label?: string; rows: (RowT | null | false | undefined)[] }) {
  const c = useColors();
  const list = rows.filter(Boolean) as RowT[];
  if (!list.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {label ? <T size={12.5} weight="black" color={c.muted2} style={{ paddingHorizontal: 4 }}>{label}</T> : null}
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((r, i) => (
          <Pressable key={r.title} accessibilityRole="button" onPress={r.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            {r.plain ? null : r.thumb ?? <Icon name={r.icon ?? "chevron"} size={18} color={r.danger ? c.danger : c.ink} />}
            <View style={{ flex: 1, alignItems: r.plain ? "center" : undefined }}><T size={15} weight="bold" lines={1} color={r.danger ? c.danger : c.ink}>{r.title}</T></View>{r.now ? <T size={14} color={c.muted2} lines={1}>{r.now}</T> : null}
            {r.plain ? null : <Icon name={r.out ? "external" : "chevron"} size={r.out ? 14 : 13} color={c.muted} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const Money = lazy(() => import("./money")), History = lazy(() => import("./history")), Profile = lazy(() => import("./account"));

export default function Settings() { const wide = useWide(), { edit, open } = useLocalSearchParams<{ edit?: string; open?: string }>(); return wide ? <SettingsHost start={{ open: "profile" }} /> : edit === "1" ? <Redirect href="/account" /> : open && ["profile", "money", "history"].includes(open) ? <Redirect href={(open === "profile" ? "/account" : `/${open}`) as never} /> : <SettingsIn />; }
export function SettingsIn() {
  const c = useColors();
  const themePref = useThemePref();
  const toast = useToast();
  const qc = useQueryClient();
  const { spot } = useSpot(), openIn = spot.open;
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
  const [picked, setOpen] = useState<"" | "profile" | "account" | "notif" | "privacy" | "hidden" | "money" | "history">(["profile", "account", "notif", "privacy", "money", "history"].includes(openIn ?? "") ? (openIn as "notif") : openIn === "look" ? "account" : "");
  const [out, setOut] = useState(openIn === "out");
  const [bring, setBring] = useState(openIn === "invite");
  const [suggest, setSuggest] = useState(openIn === "bug");
  const [busy, setBusy] = useState(false);
  // something else in the popup sent us to a part
  const firstSpot = useRef(spot);
  useEffect(() => { if (firstSpot.current === spot || !spot.open) return; firstSpot.current = spot; const k = spot.open; if (k === "invite") setBring(true); else if (k === "bug") setSuggest(true); else if (k === "out") setOut(true); else setOpen(k as "notif"); }, [spot]);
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
  if (!me.data) return <Screen title="settings"><Loading /></Screen>;
  const p = me.data;
  const priv = ((p).privacy ?? {}) as Record<string, boolean>;
  const refresh = () => qc.invalidateQueries({ queryKey: ["me"] });
  const save = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); await refresh(); toast(ok); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const open = picked || (wide ? "profile" : "");   // on a computer one section is always showing beside the menu
  const close = () => setOpen("");
  const nHidden = Object.keys(hidden).length, nMuted = Object.keys(muted).length, nBlocked = (blocks.data ?? []).length;
  const whereSub = p.location_mode === "off" ? "hidden from everyone" : p.location_mode === "groups" ? "only the groups you picked" : "your friends";
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <Row key={label} style={{ minHeight: wide ? 42 : 50, borderBottomWidth: 1, borderBottomColor: c.div }}>
      <T size={15} weight="bold" lines={1} style={{ flex: 1 }}>{label}</T>
      <Switch accessibilityLabel={label} disabled={busy} value={value} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={onChange} />
    </Row>
  );

  const duck = (
      // the bottom of the page. the duck is worth a tap
      <Pressable accessibilityLabel="The duck" onPress={fly} style={{ alignSelf: "center", alignItems: "center", gap: 4, paddingVertical: 10 }}>
        <Logo height={30} />
      </Pressable>
  );
  const whereUi = <>
        <T size={13} weight="black" color={c.muted2}>who sees where you are</T>
        <Segmented options={[["friends", "friends"], ["groups", "groups only"], ["off", "hidden"]]} value={p.location_mode} onChange={(v) => save(async () => { await api.updateMe({ location_mode: v }); if (v === "off") await stopSharing(); }, v === "off" ? "you're hidden" : "saved")} />
        <T size={12.5} color={c.muted2}>{p.location_mode === "off" ? "nobody sees where you are. you won't see friends on the map either." : p.location_mode === "groups" ? "only people in the groups you choose see you." : "everyone you've added as a friend sees you. never strangers, orgs or the school."}</T>
        {wide ? <Group rows={[{ icon: "people", title: "close friends and groups", onPress: () => router.push("/location-groups") }]} /> : null}
  </>;
  const shownUi = <>
        <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 4 }}>
          <T size={13} weight="bold">always visible to students at your school</T>
          <T size={12.5} color={c.muted2} asis>your photo, class year and the verified check. your name shows as {shortName(p.full_name)} to people who aren't your friends, and in full to friends.</T>
        </View>
        <T size={13} weight="black" color={c.muted2}>everyone can see · off keeps it to friends</T>
        <View>
        {([["major", "major"], ["hometown", "where you're from"], ["interests", "interests"], ["orgs", "orgs you're in"]] as const).map(([k, label]) =>
          toggle(label, !priv[k], (v) => save(() => api.updateMe({ privacy: { ...priv, [k]: !v } } as never), v ? "visible to everyone" : "friends only")))}
        {toggle("show when i'm here", priv.hide_online !== true, (v) => save(() => api.updateMe({ privacy: { ...priv, hide_online: !v } } as never), v ? "friends see a dot when you're here" : "your dot is off, and so are theirs"))}
        {toggle("open to meeting people", !!priv.open, (v) => save(() => api.updateMe({ privacy: { ...priv, open: v } } as never), v ? "you're on the list" : "you're off the list"))}</View>
  </>;
  const hiddenUi = <>        <T size={13} weight="black" color={c.muted2}>blocked · they can't see you or message you</T>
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
  </>;
  const panes = (
    <>
      {wide ? null : <><Pane open={open === "privacy"} onClose={close} title="privacy and location" max="88%">{whereUi}{shownUi}
        {wide ? null : <Group rows={[
          { icon: "close", title: "blocked people", now: nBlocked ? String(nBlocked) : undefined, onPress: () => setOpen("hidden") },
          { icon: "eyeoff", title: "hidden and muted", now: nHidden + nMuted ? String(nHidden + nMuted) : undefined, onPress: () => setOpen("hidden") },
          { icon: "people", title: "close friends and groups", onPress: () => { close(); router.push("/location-groups"); } },
          { icon: "addfriend", title: "friends and requests", onPress: () => { close(); openFriends(); } },
        ]} />}
      </Pane>
      <Pane open={open === "hidden"} onClose={() => setOpen("privacy")} title="blocked, muted and hidden" max="88%">{hiddenUi}</Pane></>}

      <Pane open={open === "notif"} onClose={close} title="notifications">
        <View>{NOTIFY.map(([kind, label]) => toggle(label, !(p.muted_kinds ?? []).includes(kind), (v) => save(() => api.updateMe({ muted_kinds: v ? (p.muted_kinds ?? []).filter((k) => k !== kind) : [...(p.muted_kinds ?? []), kind] }), v ? "on" : lineFor("notificationsOff"))))}</View>
      </Pane>

      <Pane open={open === "account"} onClose={close} title="account" max="88%"><AccountInfo role={role.data}><Row gap={12} style={{ minHeight: 48 }}><T size={15} weight="bold" lines={1} style={{ flex: 1 }}>theme</T><View style={{ flexShrink: 0 }}><Segmented options={[["system", "auto"], ["light", "light"], ["dark", "dark"]]} value={themePref} onChange={(k) => setThemePref(k)} /></View></Row></AccountInfo></Pane>
    </>
  );
  return (
    <Screen full="pop" title={wide ? undefined : "settings"} width={wide ? 0 : undefined} scroll={!wide}>
      {wide ? (
        <SideMenu on={open === "hidden" ? "privacy" : open} at={open === "hidden" ? "hidden" : undefined} parts={open === "privacy" || open === "hidden" ? [{ key: "where", label: "where you are", body: () => whereUi }, { key: "shown", label: "on your profile", body: () => shownUi }, { key: "hidden", label: "blocked and hidden", body: () => hiddenUi }] : undefined} foot={<View style={{ paddingTop: 14, gap: 10 }}>
          <Row gap={14} style={{ paddingHorizontal: 10 }}>{([["support", "/support"], ["privacy", "/privacy"], ["terms", "/terms"]] as const).map(([label, to]) => <T key={label} size={13} weight="bold" color={c.muted2} onPress={() => outside(to)}>{label}</T>)}</Row>
          {duck}
        </View>}
          groups={settingsGroups({ role: role.data, code: needsCode, here: (k) => (k === "invite" ? setBring(true) : k === "bug" ? setSuggest(true) : k === "out" ? setOut(true) : setOpen(k as "notif")) })}>
          {panes}
          {/* whole pages of their own on a phone; here they open beside the bar */}
          {open === "money" || open === "history" || open === "profile" ? <>{open === "profile" ? null : <MenuTitle >{open}</MenuTitle>}<Embedded.Provider value><Suspense fallback={<Loading />}>{open === "money" ? <Money /> : open === "history" ? <History /> : <Profile />}</Suspense></Embedded.Provider></> : null}
        </SideMenu>
      ) : <>
      {/* the team's way in sits first and looks different, so it's never mistaken for an ordinary setting */}
      {role.data ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/admin")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 16, borderRadius: rad.lg, ...pol(c, pressed ? fx.inkDeep : c.ink)})}>
          <Icon name="shield" size={20} color={c.bg} />
          <View style={{ flex: 1 }}><T size={15.5} weight="black" color={c.bg}>{role.data === "admin" ? "admin" : "campus mod"}</T></View>
          <Icon name="chevron" size={13} color={c.bg} />
        </Pressable>
      ) : null}
      {role.data === "admin" && !needsCode ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/admin?as=mod" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", height: 32, paddingHorizontal: 12, marginTop: -6, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="eye" size={14} color={c.muted2} /><T size={12.5} weight="bold" color={c.muted2}>see the campus mod view</T>
        </Pressable>
      ) : null}
      {/* the semester recap is off for everyone for now (Dec 12); admins can still open it from here to see it */}
      {role.data === "admin" ? <Group label="mods only" rows={[{ thumb: <View pointerEvents="none" style={{ width: 22, alignItems: "center" }}><GooseRide ride="rocket" height={22} play={false} /></View>, title: "your semester on rally", onPress: () => router.push("/wrapped") }]} /> : null}


      <Group rows={[
        { thumb: <Avatar name={p.full_name} path={p.avatar_path} size={30} />, title: "profile", onPress: () => router.push("/account") },
        { icon: "lock", title: "account", onPress: () => setOpen("account") },
      ]} />
      <Group rows={[
        { icon: "bell", title: "notifications", now: (p.muted_kinds ?? []).length ? `${(p.muted_kinds ?? []).length} off` : undefined, onPress: () => setOpen("notif") },
        { icon: "eye", title: "privacy and location", onPress: () => setOpen("privacy") },
      ]} />

      <Group label="yours" rows={[
        { icon: "cal", title: "my creator page", onPress: () => router.push("/creator" as never) },
        { icon: "dollar", title: "your money", onPress: () => router.push("/money") },
        { icon: "clock", title: "history", onPress: () => router.push("/history") },
      ]} />

      <Group label="rally" rows={[
        { icon: "send", title: "invite friends", onPress: () => setBring(true) },
        { icon: "flag", title: "report a bug or suggest something", onPress: () => setSuggest(true) },
      ]} />
      <Row gap={8} style={{ marginTop: -4 }}>
        {([["support", "/support"], ["privacy", "/privacy"], ["terms", "/terms"]] as const).map(([label, to]) => (
          <Pressable key={label} accessibilityRole="link" onPress={() => outside(to)} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.card })}><T size={15} weight="bold">{label}</T></Pressable>
        ))}
      </Row>

      <Group rows={[{ title: "sign out", plain: true, onPress: () => setOut(true) }]} />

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

      <SignOutSheet open={out} onClose={() => setOut(false)} />
      <BringRallySheet open={bring} onClose={() => setBring(false)} />

      {wide ? null : panes}
      <SuggestSheet open={suggest} onClose={() => setSuggest(false)} start="bug" only={["bug", "app"]} />
    </Screen>
  );
}
