import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { BulkInviteSheet } from "@/components/BulkInvite";
import { Pressable, Share, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Loading, Screen, T } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

/** Right after starting an org: the few things that make it real, in order. */
export default function OrgSetup() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const me = useMe();
  const [bulk, setBulk] = useState(false);
  const o = q.data?.org as (api.Org & { page?: api.OrgPage }) | undefined;
  if (!o) return <Screen title=""><Loading /></Screen>;
  const members = (q.data?.members ?? []).length;
  const events = ((q.data as any)?.events ?? []).length;
  const steps: { key: string; icon: IconName; title: string; sub: string; done: boolean; go: () => void }[] = [
    { key: "page", icon: "edit", title: "make your page yours", sub: "a banner, a line about what you do, your instagram", done: !!o.page?.banner_path || !!o.about, go: () => router.push(`/org/tools/${o.id}?tab=page` as never) },
    { key: "invite", icon: "addfriend", title: "bring your members in", sub: "paste your email list and everyone is invited in one step", done: members > 1, go: () => setBulk(true) },
    { key: "link", icon: "share", title: "drop the link in your group chat", sub: "for anyone not on your list. they join in one tap", done: members > 3, go: () => Share.share({ message: `join ${o.name} on rally · ${api.shareLink("o", o, (me.data as any)?.ref_code)}` }).catch(() => {}) },
    { key: "event", icon: "cal", title: "post your first event", sub: "even a casual meetup. it shows on the campus feed", done: events > 0, go: () => router.push(`/compose?kind=event&org=${o.id}` as never) },
    { key: "dues", icon: "dollar", title: "set up dues", sub: "collect dues and ticket money in the app, no venmo chasing", done: !!o.money_on, go: () => router.push(`/org/dues/${o.id}` as never) },
  ];
  const left = steps.filter((s) => !s.done).length;
  return (
    <Screen title="">
      <View style={{ alignItems: "center", gap: 8, marginTop: -6 }}>
        <Avatar name={o.name} path={o.logo_path} id={o.id} size={72} square bg={o.color} />
        <T size={26} weight="display" asis center>{o.name} is up</T>
        <T size={14} color={c.muted2} center>{left ? `${left} quick things and you're ready for members` : "you're all set · members can find and join you"}</T>
      </View>
      <View style={{ gap: 10 }}>
        {steps.map((s, i) => (
          <Pressable key={s.key} onPress={s.go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : s.key === "dues" && !s.done ? c.butter : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 42, height: 42, borderRadius: rad.md, backgroundColor: s.done ? c.ink : c.soft, alignItems: "center", justifyContent: "center" }}>{s.done ? <Icon name="check" size={18} color={c.bg} stroke={3} /> : <Icon name={s.icon} size={18} color={c.ink} />}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={15.5} weight="black" style={s.done ? { textDecorationLine: "line-through", opacity: 0.55 } : undefined}>{i + 1}. {s.title}</T>
              <T size={12.5} color={c.muted2}>{s.sub}</T>
            </View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        ))}
      </View>
      <BulkInviteSheet org={{ id: o.id, name: o.name }} open={bulk} onClose={() => { setBulk(false); q.refetch(); }} />
      <Button kind="outline" label="go to your org" onPress={() => router.replace(`/org/${o.id}`)} />
    </Screen>
  );
}
