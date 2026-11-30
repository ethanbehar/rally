import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { Comments } from "@/components/Comments";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Avatar, Button, Card, Faces, Field, IconButton, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useEvent, useEventPeople, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { proofLine, when } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function EventScreen() {
  const c = useColors();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ev = useEvent(id);
  const people = useEventPeople(id);
  const me = useMe();
  const [rep, setRep] = useState(false);
  const [upd, setUpd] = useState(false);
  const [updText, setUpdText] = useState("");
  if (!ev.data) return <Screen title=""><Loading /></Screen>;
  const e = ev.data;
  const host = e.org?.name ?? e.host?.full_name ?? "rally";
  const rows = (people.data ?? []) as any[];
  const mine = rows.find((r) => r.user?.id === me.data?.id)?.status as "saved" | "going" | undefined;
  const going = rows.filter((r) => r.status === "going");
  const canEdit = e.host?.id === me.data?.id; // org officers can post updates from the org page too
  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const set = async (st: "saved" | "going" | null) => {
    try { st ? await api.rsvp(e.id, st) : await api.unsave(e.id); people.refetch(); } catch (er) { toast(friendlyError(er)); }
  };

  return (
    <Screen title="" right={<Row gap={0}><IconButton name="share" label="Share" onPress={() => Share.share({ message: `${e.title} · ${when(e.starts_at)}\nhttps://${domain}/e/${e.id}` })} /><IconButton name="flag" label="Report" onPress={() => setRep(true)} /></Row>}>
      <Pressable onPress={() => (e.org ? router.push(`/org/${e.org.id}`) : e.host && router.push(`/u/${e.host.id}`))}>
        <Row><Avatar name={host} path={e.org?.logo_path ?? e.host?.avatar_path} square={!!e.org} size={32} /><T size={15} weight="black" asis style={{ flex: 1 }}>{host}</T><Icon name="chevron" size={14} color={c.muted} /></Row>
      </Pressable>
      {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 16 }} contentFit="cover" /> : null}
      <T size={27} weight="display" asis>{e.title}</T>
      <View style={{ gap: 2 }}>
        <T size={14} weight="black" color={c.roseInk}>{when(e.starts_at)}</T>
        {e.location_name ? <T size={14} color={c.muted2} asis onPress={() => e.lat && Linking.openURL(`http://maps.apple.com/?ll=${e.lat},${e.lng}&q=${encodeURIComponent(e.location_name!)}`)}>{e.location_name}</T> : null}
        {e.is_online && e.link && mine === "going" ? <T size={14} weight="bold" color={c.blueInk} onPress={() => Linking.openURL(e.link!)}>join online</T> : null}
      </View>
      <Row>
        <Button icon="save" kind={mine ? "soft" : "outline"} label={mine ? "saved" : "save"} onPress={() => set(mine ? null : "saved")} style={{ flex: 1 }} />
        <Button icon="check" kind={mine === "going" ? "ink" : "outline"} label="i'm going" onPress={() => set(mine === "going" ? "saved" : "going")} style={{ flex: 1 }} />
      </Row>
      {rows.length ? (
        <Card>
          <Row><Faces names={going.slice(0, 3).map((r) => r.user.full_name)} paths={going.slice(0, 3).map((r) => r.user.avatar_path)} size={28} />
            <T size={14} weight="bold" asis style={{ flex: 1 }}>{proofLine(going.map((r) => r.user.full_name), going.length, "going") || `${rows.length} saved`}</T></Row>
          <T size={12.5} color={c.muted2}>{going.length} going · {rows.length} saved{e.capacity ? ` · ${Math.max(0, e.capacity - going.length)} spots left` : ""}</T>
        </Card>
      ) : null}
      {e.description ? <View style={{ gap: 4 }}><T size={13} weight="black" color={c.muted2}>about</T><T size={15} asis>{e.description}</T></View> : null}
      {canEdit ? <Button kind="soft" icon="megaphone" label="post an update" onPress={() => setUpd(true)} /> : null}
      <Comments type="event" id={e.id} />
      <ReportSheet target={rep ? { type: "event", id: e.id } : null} onClose={() => setRep(false)} />
      <Sheet open={upd} onClose={() => setUpd(false)} title="post an update" sub="everyone who saved this gets it">
        <Field value={updText} onChangeText={setUpdText} placeholder="e.g. we moved to the '86 field" multiline maxLength={500} />
        <Button label="post update" onPress={async () => { try { await api.postEventUpdate(e.id, updText.trim()); setUpd(false); setUpdText(""); toast("update posted"); } catch (er) { toast(friendlyError(er)); } }} disabled={!updText.trim()} />
      </Sheet>
    </Screen>
  );
}
