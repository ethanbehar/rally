// "your spaces" from social's + menu: your class, student groups anyone can join, and where you live.
// Everything you can be part of without an invite, in one place.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useMe, useMyOrgs, useOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Row, Sheet, T, useToast } from "./ui";

export function SpacesSheet({ open, onClose, onOpenOrg }: { open: boolean; onClose: () => void; onOpenOrg: (id: string) => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const orgs = useOrgs();
  const mine = useMyOrgs();
  const homes = useQuery({ queryKey: ["homes"], queryFn: api.homes, enabled: open });
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const yr = me.data?.class_year;
  const myIds = new Set(((mine.data ?? []) as any[]).map((m) => m.org?.id));
  const groups = ((orgs.data ?? []) as any[]).filter((o) => o.student_group && o.listed).map((o) => ({ ...o, n: o.members?.[0]?.count ?? 0 })).sort((a, b) => b.n - a.n);
  const [allGroups, setAllGroups] = useState(false);
  const shownGroups = allGroups ? groups : groups.slice(0, 12);
  const home = homes.data?.mine ?? null;
  const halls = (homes.data?.homes ?? []).filter((h) => h.id !== home?.id && (!find.trim() || h.name.toLowerCase().includes(find.trim().toLowerCase())));
  const join = async (o: any) => {
    if (myIds.has(o.id)) { onClose(); onOpenOrg(o.id); return; }
    setBusy(o.id);
    try { await api.joinOrg(o.id); await qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); toast(`you're in ${o.name}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(null); }
  };
  const live = async (h: api.HomeRow) => {
    if (h.kind === "off") { onClose(); router.push("/home-space"); return; }
    setBusy(h.id);
    try { await api.joinHome(h.id); qc.invalidateQueries({ queryKey: ["homes"] }); qc.invalidateQueries({ queryKey: ["threads"] }); toast(`you're in ${h.name}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(null); }
  };
  const label = (t: string) => <T size={13} weight="bold" color={c.tanInk} style={{ marginTop: 6 }}>{t}</T>;
  return (
    <Sheet open={open} onClose={onClose} title="your spaces">
      {yr ? (
        <Pressable onPress={() => { onClose(); router.push("/class"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 18, borderWidth: 1.5, borderColor: c.dimPink, backgroundColor: pressed ? c.press : c.card })}>
          <View style={{ width: 46, height: 46, borderRadius: 13, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={15} weight="bold" color={c.bg}>'{String(yr).slice(2)}</T></View>
          <View style={{ flex: 1 }}><T size={16} weight="black">class of {yr}</T><T size={13} color={c.muted2}>from your profile</T></View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>
      ) : null}
      {groups.length ? (
        <>
          {label("groups · join any, lurking is fine")}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {shownGroups.map((g) => {
              const inIt = myIds.has(g.id);
              return (
                <Pressable key={g.id} disabled={busy === g.id} onPress={() => join(g)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 40, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: inIt ? c.ink : c.dimPink, backgroundColor: inIt ? c.ink : pressed ? c.press : c.card, opacity: busy === g.id ? 0.6 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
                  {inIt ? <Icon name="check" size={13} color={c.bg} stroke={2.6} /> : null}
                  <T size={14.5} weight="bold" asis color={inIt ? c.bg : c.ink}>{g.name}</T>
                  {g.n ? <T size={12.5} color={inIt ? c.bg : c.muted2}>{g.n}</T> : null}
                </Pressable>
              );
            })}
            {groups.length > 12 ? (
              <Pressable onPress={() => setAllGroups(!allGroups)} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: 14, justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={14} weight="bold" color={c.muted2}>{allGroups ? "show fewer" : `see all ${groups.length}`}</T>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}
      {label("where do you live?")}
      {home ? (
        <Pressable onPress={() => { onClose(); router.push("/home-space"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, backgroundColor: pressed ? c.press : c.soft })}>
          <Icon name="home" size={17} color={c.ink} />
          <T size={15} weight="bold" asis style={{ flex: 1 }}>{home.name}</T>
          <T size={13} weight="bold" color={c.muted2}>open</T>
        </Pressable>
      ) : null}
      <Row gap={8} style={{ borderBottomWidth: 1.5, borderBottomColor: c.dimPink, paddingVertical: 6 }}>
        <Icon name="search" size={16} color={c.muted2} />
        <TextInput value={find} onChangeText={setFind} placeholder={home ? "moved? search dorms & streets" : "search dorms & streets"} placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body, paddingVertical: 6 }} />
      </Row>
      {(home && !find.trim() ? [] : halls.slice(0, find.trim() ? 30 : 12)).map((h, i) => (
        <Pressable key={h.id} disabled={busy === h.id} onPress={() => live(h)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent", opacity: busy === h.id ? 0.6 : 1 })}>
          <T size={16} asis style={{ flex: 1 }}>{h.kind === "off" ? "off campus" : h.name}</T>
          {h.ra ? <T size={13} weight="bold" color={c.tanInk}>ra verified</T> : h.people ? <T size={12.5} color={c.muted2}>{h.people} here</T> : null}
        </Pressable>
      ))}
    </Sheet>
  );
}
