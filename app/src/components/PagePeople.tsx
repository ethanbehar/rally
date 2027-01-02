// Who a page is for, while the rally team is making it: people already on rally, or an email. Only they can claim it, and
// its picture is theirs until the page has its own.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Field, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import * as claims from "@/lib/api/claims";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function PagePeople({ kind, id }: { kind: "club" | "creator"; id: string }) {
  const c = useColors(), qc = useQueryClient(), toast = useToast(), [q, setQ] = useState(""), t = q.trim(), mail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(t);
  const key = ["pagePeople", kind, id], list = useQuery({ queryKey: key, queryFn: () => claims.pagePeople(kind, id) });
  const found = useQuery({ queryKey: ["findPeople", t], queryFn: () => api.findPeople(t), enabled: t.length > 1 && !t.includes("@") });
  const run = async (fn: () => Promise<claims.PagePerson[]>) => { try { qc.setQueryData(key, await fn()); setQ(""); qc.invalidateQueries({ queryKey: ["adminCreators"] }); qc.invalidateQueries({ queryKey: ["adminClubs"] }); } catch (e) { toast(friendlyError(e)); } };
  const row = (k: string, name: string, sub: string, path: string | null | undefined, right: React.ReactNode, go?: () => void) => <Pressable key={k} disabled={!go} accessibilityRole="button" onPress={go} style={(s) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: (s as { hovered?: boolean }).hovered && go ? c.soft : "transparent" })}><Avatar name={name} path={path} size={28} /><View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{name}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>{right}</Pressable>;
  const on = list.data ?? [];
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="bold" color={c.muted2}>who it's for</T>
      {on.length ? <View>{on.map((p) => row(p.email, p.name ?? p.email, p.name ? p.email : "not on rally yet", p.avatar_path, <Pressable accessibilityLabel={`Take ${p.name ?? p.email} off`} hitSlop={8} onPress={() => { void run(() => claims.pagePersonRemove(kind, id, p.email)); }}><Icon name="close" size={12} color={c.muted2} /></Pressable>))}</View> : null}
      <Field value={q} onChangeText={setQ} placeholder={on.length ? "add another name or email" : "a name on rally, or an email"} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => { if (mail) void run(() => claims.pagePersonAdd(kind, id, t, null)); }} />
      {mail ? row("mail", t, "press to add", null, <Icon name="plus" size={14} color={c.ink} stroke={2.6} />, () => { void run(() => claims.pagePersonAdd(kind, id, t, null)); }) : (found.data ?? []).slice(0, 5).map((p) => row(p.id, p.full_name, "", p.avatar_path, <Icon name="plus" size={14} color={c.ink} stroke={2.6} />, () => { void run(() => claims.pagePersonAdd(kind, id, null, p.id)); }))}
      <T size={12.5} color={c.muted2}>{on.length ? (kind === "club" ? "only they can use its link. the first one runs the page, the rest join as officers." : "only they can claim it. its picture is theirs until you add one.") : "leave it empty and anyone you send the link to can claim it, once."}</T>
    </View>);
}
