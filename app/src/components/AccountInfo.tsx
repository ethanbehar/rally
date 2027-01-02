// What signs you in and who you are to rally: your name, your emails, the check, where you're signed in, and, last and
// small, deleting it all. Your profile (photo, bio, interests) is its own page.
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SignOutSheet } from "@/components/SignOut";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const DELETE_WORDS = "delete my account";
export function AccountInfo({ role }: { /** on the team: another admin has to take that off first */ role?: string | null }) {
  const c = useColors(), me = useMe(), qc = useQueryClient(), toast = useToast();
  const [on, setOn] = useState<"" | "name" | "email" | "out" | "delete">(""), [v, setV] = useState(""), [busy, setBusy] = useState(false);
  const p = me.data; if (!p) return null;
  const days = p.name_changed_at ? Math.ceil((new Date(p.name_changed_at).getTime() + 60 * 864e5 - Date.now()) / 864e5) : 0;
  const open = (k: typeof on, now = "") => { setV(now); setOn(k); };
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); await qc.invalidateQueries({ queryKey: ["me"] }); setOn(""); toast(ok); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const mail = v.trim().toLowerCase(), badMail = !!mail && (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail) || /\.edu$/i.test(mail));
  const row = (label: string, value: string, go?: () => void, act = "change", note?: ReactNode) => (
    <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: label === "name" || label === "signing in" ? 0 : 1, borderTopColor: c.div }}>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}><T size={13} color={c.muted2}>{label}</T><T size={15} weight="bold" asis lines={1}>{value}</T>{note}</View>
      {go ? <Button small kind="soft" label={act} onPress={go} /> : null}
    </View>);
  const box = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" } as const;
  return (
    <View style={{ gap: 12 }}>
      <View style={box}>
        {row("name", p.full_name, days > 0 ? undefined : () => open("name", p.full_name), "change", days > 0 ? <T size={12.5} color={c.muted2}>you can change it again in {days} {days === 1 ? "day" : "days"}</T> : undefined)}
        {row("school email", (p as { school_email?: string | null }).school_email ?? "")}
        {row("personal email", p.personal_email ?? "none yet", () => open("email", p.personal_email ?? ""), p.personal_email ? "change" : "add", p.personal_email ? undefined : <T size={12.5} color={c.muted2}>keeps your account after you graduate</T>)}
        {row("verified check", p.verified ? "you have it" : "not yet", p.verified ? undefined : () => router.push("/verify"), "get it")}
      </View>
      <View style={box}>
        {row("signing in", "a code sent to your email", undefined, "", <T size={12.5} color={c.muted2}>there's no password to forget or leak</T>)}
        {row("where you're signed in", "this one, and any others", () => setOn("out"), "sign out")}
      </View>
      <Pressable accessibilityRole="button" onPress={() => open("delete")} style={{ alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 4 }}><T size={13} weight="bold" color={c.muted2}>delete my account</T></Pressable>

      <Sheet open={on === "name"} onClose={() => setOn("")} title="your name" sub={p.verified ? "once every 60 days. your verified check goes until you scan your id again" : "once every 60 days"}>
        <Field value={v} onChangeText={setV} placeholder="first and last name" autoCapitalize="words" maxLength={60} autoFocus />
        <Button label="change it" loading={busy} disabled={v.trim() === p.full_name || v.trim().length < 3} onPress={() => run(() => api.setName(v), "name updated")} />
      </Sheet>
      <Sheet open={on === "email"} onClose={() => setOn("")} title="personal email" sub="only you see it">
        <Field value={v} onChangeText={setV} placeholder="you@gmail.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={120} autoFocus />
        {badMail && /\.edu$/i.test(mail) ? <T size={12.5} color={c.danger}>not your school one. that shuts off after you graduate</T> : null}
        <Button label="save" loading={busy} disabled={badMail || mail === (p.personal_email ?? "")} onPress={() => run(() => api.updateMe({ personal_email: mail || null }), "saved")} />
      </Sheet>
      <SignOutSheet open={on === "out"} onClose={() => setOn("")} />
      <Sheet open={on === "delete"} onClose={() => setOn("")} title="delete your account?" sub="your profile, posts, chats and friends are gone for good">
        {role ? <T size={14.5}>you're {role === "admin" ? "an admin" : "a campus mod"}. another admin has to take that off your account first.</T> : <>
          <T size={14.5}>cash out first: money left in your balance is lost. to keep a copy of your things, download your data from history.</T>
          <Field label={`type "${DELETE_WORDS}"`} value={v} onChangeText={setV} autoCapitalize="none" autoCorrect={false} placeholder={DELETE_WORDS} />
          <Row gap={8}><Button kind="soft" label="keep it" style={{ flex: 1 }} onPress={() => setOn("")} /><Button kind="danger" label="delete for good" style={{ flex: 1 }} loading={busy} disabled={v.trim().toLowerCase() !== DELETE_WORDS} onPress={async () => { setBusy(true); try { await api.deleteAccount(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /></Row>
        </>}
      </Sheet>
    </View>);
}
