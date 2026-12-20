import { pol, polished } from "@/lib/frost";
// The admin dropdown under the school name: switch which school you're looking at, or over to the town community.
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { CommunityBadge, TOWN_COLOR } from "@/components/CommunityTitle";
import { Pop, T, useToast } from "@/components/ui";
import { useIsAdmin, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { clearCache } from "@/lib/cachePersist";
import { setCommunityMode, useCommunityMode } from "@/lib/community";
import { setScope } from "@/lib/scope";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// everything on screen was the other school's: empty it and load this one's straight away (no pull-to-refresh, no reopening)
async function refreshAll(qc: ReturnType<typeof useQueryClient>, next?: { id: string; name: string; short_name: string; home: boolean }) {
  await qc.cancelQueries();
  clearCache();   // the copy saved for reopening the app is the other school's too
  // the name at the top changes straight to the school picked (never "campus" while the rest loads)
  if (next) qc.setQueryData(["school"], (old: any) => ({ ...(old ?? {}), id: next.id, name: next.name, short_name: next.short_name, home: next.home, color: (next as any).color ?? null, banner_path: null }));
  await qc.resetQueries({ predicate: (q) => q.queryKey[0] !== "school" });
  qc.invalidateQueries({ queryKey: ["school"] });
}
export function SpaceMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const isAdmin = useIsAdmin();
  const school = useSchool();
  const community = useCommunityMode();
  const schools = useQuery({ queryKey: ["adminSchools"], queryFn: api.adminSchools, enabled: !!isAdmin.data });
  const [find, setFind] = useState("");
  useEffect(() => { if (!open) setFind(""); }, [open]);
  if (!open || !isAdmin.data) return null;
  // yours and the one you're looking at stay on top; the rest by name
  const all = [...(schools.data ?? [])].sort((a, b) => Number(b.home) - Number(a.home) || Number(b.viewing) - Number(a.viewing) || a.short_name.localeCompare(b.short_name));
  const f = find.trim().toLowerCase();
  const shown = f ? all.filter((s2) => s2.short_name.toLowerCase().includes(f) || ((s2 as { name?: string }).name ?? "").toLowerCase().includes(f)) : all;
  const town = (school.data?.city ?? "town").split(",")[0];
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 }}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,20,10,0.25)" }} />
      <Pop style={{ position: "absolute", top: insets.top + 58, left: 12, width: 306 }}>
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 8, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 12 } }}>
          <T size={11} weight="bold" color={c.muted2} style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6 }}>switch community</T>
          {/* with lots of schools: a search box, and the list scrolls */}
          {all.length > 6 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 4, marginBottom: 4, paddingHorizontal: 12, borderRadius: rad.md, ...polished(c) }}>
              <Icon name="search" size={15} color={c.muted2} />
              <TextInput maxFontSizeMultiplier={1.3} value={find} onChangeText={setFind} placeholder="find a school" placeholderTextColor={c.muted2} autoCorrect={false} style={{ flex: 1, fontSize: 15, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
            </View>
          ) : null}
          <ScrollView style={{ maxHeight: 52 * 6.5 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {!shown.length ? <T size={13.5} color={c.muted2} style={{ padding: 12 }}>no school by that name</T> : null}
          {shown.map((s2) => {
            const here = s2.viewing && !community;
            return (
              <Pressable key={s2.id} onPress={async () => {
                onClose();
                if (community) setCommunityMode(false);
                if (s2.viewing) { if (community) toast(`back to ${s2.short_name}`); return; }
                try { await api.adminViewSchool(s2.home ? null : s2.id); setScope("school"); await refreshAll(qc, s2); toast(s2.home ? `back to ${s2.short_name}` : `looking at ${s2.short_name} as an admin`); } catch (e) { toast(friendlyError(e)); }
              }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 52, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: here ? c.soft : pressed ? c.press : "transparent" })}>
                <CommunityBadge short={s2.short_name} color={s2.color} />
                <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{s2.short_name}</T><T size={12} color={c.muted2} asis lines={1}>{s2.name}</T></View>
                {here ? <Icon name="check" size={16} color={c.roseInk} stroke={2.6} /> : null}
              </Pressable>
            );
          })}
          </ScrollView>
          <Pressable onPress={() => { onClose(); if (!community) { setCommunityMode(true); toast(`switched to ${town}`); } }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 52, paddingHorizontal: 10, marginTop: 4, borderRadius: rad.md, ...pol(c, community ? c.soft : pressed ? c.press : "transparent"), borderTopWidth: 1, borderTopColor: c.div })}>
            <CommunityBadge short={town} color={TOWN_COLOR} />
            <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{town}</T><T size={12} color={c.muted2}>local community</T></View>
            {community ? <Icon name="check" size={16} color={c.roseInk} stroke={2.6} /> : null}
          </Pressable>
          {/* the admin pages, one tap from wherever you're looking */}
          <Pressable onPress={() => { onClose(); router.push("/admin" as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 48, paddingHorizontal: 10, marginTop: 4, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent", borderTopWidth: 1, borderTopColor: c.div })}>
            <View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="chart" size={16} color={c.bg} /></View>
            <T size={15} weight="bold" style={{ flex: 1 }}>admin dashboard</T>
            <Icon name="chevron" size={13} color={c.muted} />
          </Pressable>
        </View>
      </Pop>
    </View>
  );
}
