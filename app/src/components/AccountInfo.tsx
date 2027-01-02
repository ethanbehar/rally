// Everything about you that nobody else sees: your emails, the check, where you live, signing in, and, last and small,
// deleting it all. What people do see (your name, photo, bio, interests) is your profile.
import { Group } from "@/components/RowGroup";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { HomePicker } from "@/components/HomePicker";
import { SignOutSheet } from "@/components/SignOut";
import { Icon } from "@/components/Icon";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const DELETE_WORDS = "delete my account";
export function AccountInfo({ role, children }: { /** more of its rows */ children?: ReactNode; /** on the team: another admin has to take that off first */ role?: string | null }) {
  const c = useColors(), me = useMe(), qc = useQueryClient(), toast = useToast();
  const [on, setOn] = useState<"" | "home" | "email" | "out" | "delete">(""), [v, setV] = useState(""), [busy, setBusy] = useState(false);
  const homes = useQuery({ queryKey: ["homes"], queryFn: api.homes }), mine = homes.data?.mine ?? null, locked = mine?.can_switch_at && new Date(mine.can_switch_at) > new Date() ? new Date(mine.can_switch_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase() : null;
  const p = me.data; if (!p) return null;
  const download = async () => { toast("getting it ready"); try { const body = JSON.stringify(await api.exportMyData(), null, 2); if (Platform.OS === "web") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "application/json" })); a.download = "my-rally-data.json"; a.click(); toast("downloaded"); } else await Share.share({ message: body }); } catch (e) { toast(friendlyError(e)); } };
  const open = (k: typeof on, now = "") => { setV(now); setOn(k); };
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); await qc.invalidateQueries({ queryKey: ["me"] }); setOn(""); toast(ok); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const mail = v.trim().toLowerCase(), badMail = !!mail && (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail) || /\.edu$/i.test(mail));
  const row = (label: string, value: string, go?: () => void, act = "change", later?: string) => (
    <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, borderTopWidth: label === "school email" ? 0 : 1, borderTopColor: c.div }}>
      <T size={14.5} color={c.muted2} lines={1} style={{ width: 118 }}>{label}</T><T size={15} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{value}</T>
      {go ? <Button small kind="soft" label={act} onPress={go} /> : later ? <T size={13.5} color={c.muted2} lines={1}>{later}</T> : null}
    </View>);
  const box = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" } as const;
  return (
    <View style={{ gap: 12 }}>
      <View style={box}>
        {row("school email", (p as { school_email?: string | null }).school_email ?? "")}
        {row("personal email", p.personal_email ?? "none yet", () => open("email", p.personal_email ?? ""), p.personal_email ? "change" : "add")}
        {row("verified", p.verified ? "yes" : "not yet", p.verified ? undefined : () => router.push("/verify"), "get verified")}
        {row("lives", mine ? (mine.kind === "off" ? mine.area ?? "off campus" : mine.name) : "not set", locked ? undefined : () => setOn("home"), mine ? "change" : "add", locked ? `change after ${locked}` : undefined)}
        {row("signing in", "emailed code", () => setOn("out"), "sign out")}
      </View>
      {children}
      <Group rows={[{ title: "download my data", icon: "download", onPress: () => void download() }, { title: "delete my account", icon: "trash", danger: true, onPress: () => open("delete") }]} />

      <Sheet open={on === "home"} onClose={() => setOn("")} title="where you live"><HomePicker onDone={() => { setOn(""); void homes.refetch(); }} onCancel={() => setOn("")} onRemove={async () => { try { await api.leaveHome(); await homes.refetch(); setOn(""); toast("removed"); } catch (e) { toast(friendlyError(e)); } }} /></Sheet>
      <Sheet open={on === "email"} onClose={() => setOn("")} title="personal email" sub="only you see it">
        <Field value={v} onChangeText={setV} placeholder="you@gmail.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={120} autoFocus />
        {badMail && /\.edu$/i.test(mail) ? <T size={12.5} color={c.danger}>not your school one. that shuts off after you graduate</T> : null}
        <Button label="save" loading={busy} disabled={badMail || mail === (p.personal_email ?? "")} onPress={() => run(() => api.updateMe({ personal_email: mail || null }), "saved")} />
      </Sheet>
      <SignOutSheet open={on === "out"} onClose={() => setOn("")} />
      <Sheet open={on === "delete"} onClose={() => setOn("")} title="delete your account?" sub="your profile, posts, chats and friends are gone for good">
        {role ? <T size={14.5}>you're {role === "admin" ? "an admin" : "a campus mod"}. another admin has to take that off your account first.</T> : <>
          <T size={14.5}>cash out first: money left in your balance is lost. to keep a copy of your things, download your data first.</T>
          <Field label={`type "${DELETE_WORDS}"`} value={v} onChangeText={setV} autoCapitalize="none" autoCorrect={false} placeholder={DELETE_WORDS} />
          <Row gap={8}><Button kind="soft" label="keep it" style={{ flex: 1 }} onPress={() => setOn("")} /><Button kind="danger" label="delete for good" style={{ flex: 1 }} loading={busy} disabled={v.trim().toLowerCase() !== DELETE_WORDS} onPress={async () => { setBusy(true); try { await api.deleteAccount(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /></Row>
        </>}
      </Sheet>
    </View>);
}

/** your name is on your profile, so that's where it changes: once every 60 days */
export function NameChange() {
  const c = useColors(), me = useMe(), qc = useQueryClient(), toast = useToast(), [v, setV] = useState<string | null>(null), [busy, setBusy] = useState(false), p = me.data;
  if (!p) return null;
  const days = p.name_changed_at ? Math.ceil((new Date(p.name_changed_at).getTime() + 60 * 864e5 - Date.now()) / 864e5) : 0;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Change your name" hitSlop={8} onPress={() => (days > 0 ? toast(`you can change it again in ${days} ${days === 1 ? "day" : "days"}`) : setV(p.full_name))} style={{ padding: 6 }}><Icon name="edit" size={15} color={c.muted2} /></Pressable>
    <Sheet open={v !== null} onClose={() => setV(null)} title="your name" sub={p.verified ? "once every 60 days. your verified check goes until you scan your id again" : "once every 60 days"}>
      <Field value={v ?? ""} onChangeText={setV} placeholder="first and last name" autoCapitalize="words" maxLength={60} autoFocus />
      <Button label="change it" loading={busy} disabled={(v ?? "").trim() === p.full_name || (v ?? "").trim().length < 3} onPress={async () => { setBusy(true); try { await api.setName(v!); await qc.invalidateQueries({ queryKey: ["me"] }); setV(null); toast("name updated"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
    </Sheet></>;
}
