// A club's events, open beside its channels on a computer the way a channel is: what's coming up, with pictures.
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Loading, Row, T } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import { when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

type Ev = { id: string; title: string; starts_at: string; cover_path?: string | null; location_name?: string | null };
export function OrgEventsPane({ id }: { id: string }) {
  const c = useColors(), q = useOrg(id), me = useMe();
  const list = [...((q.data?.events ?? []) as Ev[])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const officer = ((q.data?.members ?? []) as { role: string; user?: { id: string } }[]).some((m) => m.user?.id === me.data?.id && m.role !== "member");
  const add = () => router.push(`/compose?kind=event&org=${id}` as never);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Row gap={10} style={{ height: 68, paddingLeft: 20, paddingRight: 14, borderBottomWidth: 1, borderBottomColor: c.div }}>
        <Icon name="cal" size={20} color={c.ink} /><T size={19} weight="display" style={{ flex: 1 }}>events</T>
        {officer ? <Button small icon="plus" label="add an event" onPress={add} /> : null}
      </Row>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 12, width: "100%", maxWidth: 760 }}>
        {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing coming up" action={officer ? "add an event" : undefined} onAction={officer ? add : undefined} /> : list.map((e) => { const d = new Date(e.starts_at); return (
          <Pressable key={e.id} accessibilityRole="link" onPress={() => router.push(`/event/${e.id}?space=1` as never)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 16, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : c.card })}>
            {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 116, height: 84, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" /> : (
              <View style={{ width: 116, height: 84, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: c.wheatSoft }}><T size={30} weight="display" asis style={{ lineHeight: 34 }}>{d.getDate()}</T><T size={12.5} weight="bold" color={fx.inkFaint}>{d.toLocaleDateString("en-US", { month: "short" }).toLowerCase()}</T></View>)}
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}><T size={13} weight="bold" color={c.roseInk} asis lines={1}>{when(e.starts_at)}</T><T size={18} weight="bold" asis lines={2}>{e.title}</T>{e.location_name ? <T size={13.5} color={c.muted2} asis lines={1}>{e.location_name}</T> : null}</View>
            <Icon name="chevron" size={13} color={c.muted2} />
          </Pressable>); })}
      </ScrollView>
    </View>
  );
}
