import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError } from "@/lib/supabase";
import { Pressable, ScrollView, View } from "react-native";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, BANNERS, Faces, T, useToast } from "./ui";

/** An org's home inside social, as in the prototype: banner and logo, members, your role, the officers'
 *  inbox, what's coming up, photo albums, then the channels list below it. */
export function OrgPane({ orgId }: { orgId: string }) {
  const c = useColors();
  const me = useMe();
  const q = useOrg(orgId);
  const o = q.data?.org as any;
  const members = ((q.data?.members ?? []) as any[]);
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const inbox = useQuery({ queryKey: ["orgInbox", orgId], queryFn: () => api.orgInbox(orgId), enabled: officer });
  const fam = useQuery({ queryKey: ["orgFamily", orgId], queryFn: () => api.orgFamily(orgId) });
  const projects = useQuery({ queryKey: ["orgProjects", orgId], queryFn: () => api.orgProjects(orgId), enabled: !!mine });
  const qc = useQueryClient();
  const toast = useToast();
  if (!o) return <View style={{ height: 120 }} />;
  const page = (o.page ?? {}) as api.OrgPage;
  const events = (((q.data as any)?.events ?? []) as any[]).filter((e) => new Date(e.starts_at).getTime() > Date.now() - 3 * 3600e3).slice(0, 6);
  const waiting = (inbox.data ?? []).filter((m) => !m.reply).length;
  const label = { letterSpacing: 1, textTransform: "uppercase" as const, paddingHorizontal: 8, paddingTop: 14, paddingBottom: 6 };
  return (
    <View>
      <Pressable accessibilityLabel={`Open ${o.name}`} onPress={() => router.push(`/org/${o.id}`)}>
        <Image source={page.banner_path ? { uri: publicUrl("media", page.banner_path)! } : BANNERS.campus} style={{ height: 96, borderRadius: 14, marginHorizontal: 4, marginTop: 4, backgroundColor: c.soft }} contentFit="cover" />
        <View style={{ marginTop: -26, marginLeft: 16, alignSelf: "flex-start", borderRadius: 14, borderWidth: 3, borderColor: c.bg }}><Avatar name={o.name} path={o.logo_path} size={44} square bg={o.color} /></View>
        <T size={17} weight="black" asis lines={2} style={{ paddingHorizontal: 8, paddingTop: 6, letterSpacing: 0.1 }}>{o.name}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingTop: 5 }}>
          <Faces names={members.slice(0, 3).map((m) => m.user.full_name)} paths={members.slice(0, 3).map((m) => m.user.avatar_path)} size={20} />
          <T size={12.5} color={c.muted2} style={{ flex: 1 }}>{members.length} member{members.length === 1 ? "" : "s"}</T>
          <Icon name="chevron" size={13} color={c.muted} />
        </View>
      </Pressable>
      {mine ? (
        <Pressable onPress={() => router.push(officer ? `/organize/${o.id}` : `/org/${o.id}`)} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, marginLeft: 8, marginTop: 8, paddingHorizontal: 9, height: 22, borderRadius: 7, backgroundColor: c.pink }}>
          <T size={11.5} weight="bold" color={c.pinkInk} asis>{mine.title ?? (mine.role === "owner" ? "owner" : mine.role === "officer" ? "officer" : "member")}</T>
          {officer ? <Icon name="chevron" size={9} color={c.pinkInk} stroke={2.6} /> : null}
        </Pressable>
      ) : null}
      {officer ? (
        <Pressable accessibilityLabel="Org inbox" onPress={() => router.push(`/org/tools/${o.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, margin: 4, marginTop: 12, paddingHorizontal: 12, height: 50, borderRadius: 14, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
          <Icon name="box" size={17} color={c.tanInk ?? c.ink} />
          <View style={{ flex: 1 }}><T size={14} weight="bold" style={{ lineHeight: 17 }}>org inbox</T><T size={11.5} color={c.muted2} style={{ lineHeight: 14 }}>{waiting ? `${waiting} question${waiting === 1 ? "" : "s"} waiting` : "nothing waiting"}</T></View>
          {waiting ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="bold" color="#fffdf6">{waiting}</T></View> : null}
        </Pressable>
      ) : null}
      {fam.data?.parent ? (
        <Pressable accessibilityLabel={`Part of ${fam.data.parent.name}`} onPress={() => router.push(`/org/${fam.data!.parent!.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 8, marginTop: 8 }}>
          <T size={12.5} color={c.muted2}>part of</T>
          <T size={12.5} weight="bold" asis>{fam.data.parent.name}</T>
          <Icon name="chevron" size={10} color={c.muted} />
        </Pressable>
      ) : null}
      {fam.data?.committees.length ? (
        <>
          <T size={11} weight="bold" color={c.muted2} style={label}>committees</T>
          {fam.data.committees.map((k) => (
            <Pressable key={k.id} onPress={() => router.push(`/org/${k.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 8, borderRadius: 10, backgroundColor: pressed ? c.soft : "transparent" })}>
              <Avatar name={k.name} path={k.logo_path} size={28} square bg={k.color ?? undefined} />
              <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{k.name}</T>
              <T size={12} color={c.muted2}>{k.members}</T>
            </Pressable>
          ))}
        </>
      ) : null}
      {events.length ? (
        <>
          <T size={11} weight="bold" color={c.muted2} style={label}>coming up</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}>
            {events.map((e) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={({ pressed }) => ({ width: 170, padding: 12, borderRadius: 14, backgroundColor: pressed ? c.warm : c.card, gap: 2 })}>
                <T size={11.5} weight="bold" color={c.roseInk} asis lines={1}>{when(e.starts_at)}</T>
                <T size={14.5} weight="black" asis lines={1}>{e.title}</T>
                <T size={11.5} color={c.muted2} asis lines={1}>{e.location_name ?? "on campus"}</T>
                <View style={{ alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 11, height: 24, borderRadius: 12, justifyContent: "center", backgroundColor: c.soft }}><T size={11.5} weight="bold">open</T></View>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      {(page.gallery ?? []).length || officer ? (
        <>
          <T size={11} weight="bold" color={c.muted2} style={label}>photo albums</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}>
            {officer ? <Pressable accessibilityLabel="New album" onPress={() => router.push(`/org/tools/${o.id}`)} style={{ width: 110, height: 130, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center", gap: 4 }}><Icon name="plus" size={18} color={c.ink} /><T size={11.5} weight="bold">new album</T></Pressable> : null}
            {(page.gallery ?? []).map((g) => <Pressable key={g} onPress={() => router.push(`/org/${o.id}`)}><Image source={{ uri: publicUrl("media", g)! }} style={{ width: 110, height: 130, borderRadius: 14, backgroundColor: c.soft }} contentFit="cover" /></Pressable>)}
          </ScrollView>
        </>
      ) : null}
      {projects.data?.length ? (
        <>
          <T size={11} weight="bold" color={c.muted2} style={label}>projects</T>
          {projects.data.map((p) => (
            <Pressable key={p.id} onPress={async () => { if (!p.mine) { try { await api.joinProject(p.id); qc.invalidateQueries({ queryKey: ["threads"] }); toast(`you're in ${p.name}`); } catch (e) { toast(friendlyError(e)); return; } } router.push(`/chat/${p.id}`); }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 10, backgroundColor: pressed ? c.press : "transparent" })}>
              <View style={{ width: 16, alignItems: "center" }}><Icon name="folder" size={15} color={c.muted2} /></View>
              <View style={{ flex: 1 }}>
                <T size={15} asis lines={1}>{p.name}</T>
                <T size={12} color={c.muted2} asis lines={1}>{p.people} people{p.orgs && p.orgs.length > 1 ? " · with " + p.orgs.filter((x) => x.id !== orgId).map((x) => x.name).join(", ") : ""}</T>
              </View>
              {p.mine ? null : <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1.5, borderColor: c.ink, justifyContent: "center" }}><T size={12} weight="bold">join</T></View>}
            </Pressable>
          ))}
        </>
      ) : null}
      <T size={11} weight="bold" color={c.muted2} style={label}>channels</T>
      <Pressable onPress={() => router.push(`/org/${o.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 42, paddingHorizontal: 12, borderRadius: 10, backgroundColor: pressed ? c.soft : "transparent" })}>
        <View style={{ width: 16, alignItems: "center" }}><Icon name="save" size={15} color={c.muted2} /></View>
        <T size={15} style={{ flex: 1 }}>board</T>
      </Pressable>
    </View>
  );
}
