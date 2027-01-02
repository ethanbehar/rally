// Every page you run, in one place (Jan 2): your creator page and the ones you're part of, what you offer, and your clubs. Opening
// one goes to where it's changed. It sits in settings; a phone opens it on its own.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { Group } from "@/components/RowGroup";
import { Avatar, Loading, Screen } from "@/components/ui";
import { useMe, useMyOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { isHelp } from "@/lib/bookKinds";

export default function YourPages() {
  const me = useMe(), made = useQuery({ queryKey: ["creatorPagesMine"], queryFn: api.creatorPagesMine }), orgs = useMyOrgs();
  const offers = useQuery({ queryKey: ["myServices", me.data?.id], queryFn: () => api.myServices(me.data!.id), enabled: !!me.data });
  if (made.isLoading || orgs.isLoading) return <Screen title="your pages"><Loading /></Screen>;
  const mine = (made.data ?? []).some((x) => x.owner), go = (to: string) => router.push(to as never);
  const clubs = ((orgs.data ?? []) as { role: string; org: { id: string; name: string; logo_path: string | null; color?: string | null; student_group?: boolean } | null }[]).filter((m) => m.role !== "member" && m.org && !m.org.student_group);
  const add = [...(mine ? [] : [{ title: "a creator page", icon: "music" as const, onPress: () => go("/creator") }]), { title: "a service", icon: "tool" as const, onPress: () => go("/compose?kind=list&what=service") }, { title: "a club", icon: "people" as const, onPress: () => go("/org/new") }];
  return (
    <Screen title="your pages">
      <View style={{ gap: 16 }}>
        <Group label="what you make" rows={(made.data ?? []).map((x) => ({ thumb: <Avatar name={x.shown_name} path={x.shown_photo} size={30} />, title: x.shown_name, asis: true, now: x.owner ? (x.active ? (isHelp(x.kind) ? "services page" : api.creatorKindLabel(x.kind)) : "hidden") : "you're on it", onPress: () => go(x.owner ? "/creator" : `/creator?as=${x.user_id}`) }))} />
        <Group label="what you offer" rows={(offers.data ?? []).map((s) => ({ icon: "tool" as const, title: s.title, asis: true, now: s.active ? `$${s.price_cents / 100}` : "paused", onPress: () => go(`/service/${s.id}`) }))} />
        <Group label="clubs you run" rows={clubs.map((m) => ({ thumb: <Avatar name={m.org!.name} path={m.org!.logo_path} id={m.org!.id} size={30} square bg={m.org!.color ?? undefined} />, title: m.org!.name, asis: true, onPress: () => go(`/club-edit?id=${m.org!.id}`) }))} />
        <Group label={made.data?.length || offers.data?.length || clubs.length ? "add another" : "make one"} rows={add} />
      </View>
    </Screen>
  );
}
