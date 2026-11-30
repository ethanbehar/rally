import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { Comments } from "@/components/Comments";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { ActionList, Avatar, Button, Card, Faces, Field, IconButton, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useEvent, useEventPeople, useIsEventHost, useMe, useThreads } from "@/hooks/data";
import { useQuery } from "@tanstack/react-query";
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
  const isHost = useIsEventHost(id);
  const threads = useThreads();
  const [shareOpen, setShareOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);     // host: the code to show the room
  const [entry, setEntry] = useState("");                    // guest: the code they type
  const [checkOpen, setCheckOpen] = useState(false);
  const myRating = useQuery({ queryKey: ["event", id, "myRating"], queryFn: () => api.myEventRating(id) });
  const summary = useQuery({ queryKey: ["event", id, "rating"], queryFn: () => api.eventRatingSummary(id), enabled: !!isHost.data });
  const checkedIn = useQuery({ queryKey: ["event", id, "checkedIn"], queryFn: () => api.eventCheckedIn(id), enabled: !!isHost.data });
  if (!ev.data) return <Screen title=""><Loading /></Screen>;
  const e = ev.data;
  const host = e.org?.name ?? e.host?.full_name ?? "rally";
  const rows = (people.data ?? []) as any[];
  const myRow = rows.find((r) => r.user?.id === me.data?.id);
  const mine = myRow?.status as "saved" | "going" | undefined;
  const started = new Date(e.starts_at).getTime() < Date.now();
  const checkinOpen = !!(e as any).checkin_open;
  const going = rows.filter((r) => r.status === "going");
  const canEdit = !!isHost.data;
  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const set = async (st: "saved" | "going" | null) => {
    try { st ? await api.rsvp(e.id, st) : await api.unsave(e.id); people.refetch(); } catch (er) { toast(friendlyError(er)); }
  };

  return (
    <Screen title="" right={<Row gap={0}><IconButton name="share" label="Share" onPress={() => setShareOpen(true)} /><IconButton name="flag" label="Report" onPress={() => setRep(true)} /></Row>}>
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
      {checkinOpen && !canEdit ? (
        myRow?.checked_in_at ? <Card><Row><Icon name="check" color={c.money} /><T size={15} weight="black">you're checked in</T></Row></Card>
          : <Button kind="ink" icon="check" label="check in" onPress={() => setCheckOpen(true)} />
      ) : null}
      {started && !canEdit && (mine === "going" || myRow?.checked_in_at) ? (
        <Card>
          <T size={14} weight="black">{myRating.data ? "thanks for rating" : "how was it?"}</T>
          <Row gap={6}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} disabled={!!myRating.data} accessibilityRole="button" accessibilityLabel={`${n} stars`} onPress={async () => { try { await api.rateEvent(e.id, n); myRating.refetch(); } catch (er) { toast(friendlyError(er)); } }} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                <Icon name="star" size={26} color={c.butterInk} fill={(myRating.data ?? 0) >= n ? c.butterInk : "none"} />
              </Pressable>
            ))}
          </Row>
          <T size={12} color={c.muted2}>only the hosts see ratings</T>
        </Card>
      ) : null}
      {canEdit ? (
        <Card>
          <T size={13} weight="black" color={c.muted2}>host tools</T>
          {checkinOpen && code ? (
            <View style={{ alignItems: "center", gap: 2, paddingVertical: 6 }}>
              <T size={12.5} color={c.muted2}>show this code at the door</T>
              <T size={44} weight="display" style={{ letterSpacing: 8 }}>{code}</T>
            </View>
          ) : null}
          <Row>
            <Button small kind={checkinOpen ? "outline" : "ink"} icon="check" label={checkinOpen ? (code ? "close check-in" : "show code") : "open check-in"} style={{ flex: 1 }} onPress={async () => {
              try {
                if (checkinOpen && code) { await api.closeCheckin(e.id); setCode(null); } else setCode(await api.openCheckin(e.id));
                ev.refetch(); checkedIn.refetch();
              } catch (er) { toast(friendlyError(er)); }
            }} />
            <Button small kind="soft" icon="megaphone" label="post an update" style={{ flex: 1 }} onPress={() => setUpd(true)} />
          </Row>
          <T size={12.5} color={c.muted2}>{checkedIn.data?.length ?? 0} checked in{summary.data?.ratings ? ` · rated ${summary.data.average} by ${summary.data.ratings}` : ""}</T>
          {(checkedIn.data ?? []).slice(0, 30).map((p) => (
            <Row key={p.user_id}><Avatar name={p.full_name} path={p.avatar_path} size={28} /><T size={14} weight="bold" asis>{p.full_name}</T></Row>
          ))}
        </Card>
      ) : null}
      <Comments type="event" id={e.id} />
      <ReportSheet target={rep ? { type: "event", id: e.id } : null} onClose={() => setRep(false)} />
      <Sheet open={checkOpen} onClose={() => setCheckOpen(false)} title="check in" sub="type the 4-digit code the host is showing">
        <Field value={entry} onChangeText={(v) => setEntry(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" placeholder="0000" style={{ fontSize: 28, letterSpacing: 8, textAlign: "center" }} />
        <Button label="check in" disabled={entry.length !== 4} onPress={async () => { try { await api.checkIn(e.id, entry); setCheckOpen(false); setEntry(""); people.refetch(); toast("you're checked in"); } catch (er) { toast(friendlyError(er)); } }} />
      </Sheet>
      <Sheet open={shareOpen} onClose={() => setShareOpen(false)} title="share">
        <ActionList items={[{ label: "share a link", icon: "share", onPress: () => { setShareOpen(false); Share.share({ message: `${e.title} · ${when(e.starts_at)}\nhttps://${domain}/e/${e.id}` }); } }]} />
        <T size={13} weight="black" color={c.muted2}>send to a chat</T>
        {(threads.data ?? []).filter((t) => t.kind !== "task").slice(0, 12).map((t) => {
          const label = t.name ?? t.members.map((m) => m.user).filter((u) => u.id !== me.data?.id).map((u) => u.full_name).join(", ");
          return (
            <Pressable key={t.id} onPress={async () => { try { await api.shareEvent(t.id, e.id); setShareOpen(false); toast("sent"); } catch (er) { toast(friendlyError(er)); } }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Avatar name={label} size={34} square={t.kind === "org_channel"} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{label}</T><Icon name="send" size={15} color={c.muted2} />
            </Pressable>
          );
        })}
      </Sheet>
      <Sheet open={upd} onClose={() => setUpd(false)} title="post an update" sub="everyone who saved this gets it">
        <Field value={updText} onChangeText={setUpdText} placeholder="e.g. we moved to the '86 field" multiline maxLength={500} />
        <Button label="post update" onPress={async () => { try { await api.postEventUpdate(e.id, updText.trim()); setUpd(false); setUpdText(""); toast("update posted"); } catch (er) { toast(friendlyError(er)); } }} disabled={!updText.trim()} />
      </Sheet>
    </Screen>
  );
}
