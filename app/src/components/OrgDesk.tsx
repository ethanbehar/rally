import { ClubBasics } from "@/components/ClubBasics";
import { LinkInBio } from "@/components/LinkInBio";
import { OrgInsightsView } from "@/components/OrgInsights";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Chips } from "@/components/Chips";
import { DashBox, DashHead, DashRow } from "@/components/DashRow";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, Toggle, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { wsPhotos, wsQuestionHandled } from "@/lib/api/workspace";
import { Star } from "@/components/Stars";
import { ReorderSheet } from "@/components/ReorderSheet";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";


/** Officer tools: design the org's page, answer the inbox as the org, and send an announcement to every member. */
export function OrgDesk({ id, part: tab, onAnnounce }: { id: string; part: "page" | "inbox" | "announce" | "insights" | "channels"; onAnnounce: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const q = useOrg(id);
  const inbox = useQuery({ queryKey: ["orgInbox", id], queryFn: () => api.orgInbox(id), enabled: !!id });
  const [order, setOrder] = useState(false);
  const handled = async (q: string, on: boolean) => { try { await wsQuestionHandled(q, on); await inbox.refetch(); } catch (e) { toast(friendlyError(e)); } };
  const chans = useQuery({ queryKey: ["orgChannels", id], queryFn: () => api.orgChannels(id), enabled: !!id });
  const [chName, setChName] = useState("");
  const [chOfficers, setChOfficers] = useState(false);
  const [chForum, setChForum] = useState(false), [room, setRoom] = useState(false);
  const [chPick, setChPick] = useState<{ id: string; name: string | null } | null>(null);
  const [chNew, setChNew] = useState("");
  const [rmName, setRmName] = useState("");
  const [rmWho, setRmWho] = useState<Record<string, boolean>>({});
  const [rmDays, setRmDays] = useState<0 | 7 | 30>(0);
  useEffect(() => { if (id) api.sweepOrgRooms(id).catch(() => {}); }, [id]);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<any | null>(null);
  const [reply, setReply] = useState("");
  const [aTitle, setATitle] = useState("");
  const [aBody, setABody] = useState("");
  const o = q.data?.org;
  if (!o || !me.data) return <Screen title=""><Loading /></Screen>;
  const mine = ((q.data?.members ?? []) as any[]).find((m) => m.user.id === me.data!.id);
  if (!mine || mine.role === "member") return <Screen title="org tools"><Empty quiet title="officers only" sub="ask an officer to give you a role" /></Screen>;
  return (
    <Screen title={o.name}>
      {tab === "page" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 28, alignItems: "flex-start" }}>
            <View style={{ flexGrow: 1, flexBasis: 320, maxWidth: 460 }}><ClubBasics key={o.id} o={o as api.Org} owner={mine.role === "owner"} /></View>
            <View style={{ flexGrow: 1, flexBasis: 320, maxWidth: 480, gap: 14 }}>
              <LinkInBio orgId={String(id)} name={o.name} />
              <Button small icon="edit" label="edit the page" style={{ alignSelf: "flex-start" }} onPress={() => router.push(`/club-edit?id=${id}` as never)} />
            </View>
          </View>
        </>
      ) : tab === "inbox" ? (
        inbox.isLoading ? <Loading /> : !(inbox.data ?? []).length ? <Empty quiet title="no questions" /> : <DashBox>{(inbox.data ?? []).map((m, i) => (
          <View key={m.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <Avatar name={m.sender?.full_name ?? "?"} path={m.sender?.avatar_path} id={m.sender?.id} size={30} />
            <View style={{ flex: 1, minWidth: 0, gap: 4, paddingTop: 4 }}>
              <T size={15} asis style={{ lineHeight: 21 }}><T size={15} weight="bold" asis>{m.sender?.full_name}</T>  {m.body}</T>
              {m.reply ? <T size={15} asis color={c.muted2} style={{ lineHeight: 21 }}>you said  {m.reply}</T> : null}
            </View>
            {m.reply ? <T size={13} color={c.muted2} style={{ paddingTop: 6 }}>{ago(m.created_at)}</T> : m.handled_at ? <T size={14} weight="bold" color={c.muted2} onPress={() => void handled(m.id, false)} style={{ paddingTop: 6 }}>dealt with</T> : <Pressable accessibilityRole="button" accessibilityLabel="Dealt with, no reply needed" {...({ title: "dealt with, no reply needed" } as object)} onPress={() => void handled(m.id, true)} style={({ pressed }) => ({ width: 36, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="check" size={14} color={c.ink} stroke={2.6} /></Pressable>}
            <Star kind="question" id={m.id} title={m.body} />
            {m.reply || m.handled_at ? null : <Button small label="reply" onPress={() => { setReply(""); setPick(m); }} />}
          </View>))}</DashBox>
      ) : tab === "channels" ? (
        <>
          {/* the board is always first and photos second, when the club has it. the rest go in whatever order the club likes */}
          <DashBox><DashRow first icon="save" title="board" more={["always first"]} /><DashRow icon="camera" title="photos" more={["always second"]} right={<Toggle accessibilityLabel="Photos channel" value={!(q.data?.org as { photos_off?: boolean } | undefined)?.photos_off} onValueChange={async (on) => { try { await wsPhotos(id, on); qc.invalidateQueries({ queryKey: ["org", id] }); } catch (e) { toast(friendlyError(e)); } }} />} /></DashBox>
          {(chans.data ?? []).length > 1 ? <Row style={{ minHeight: 34 }}><View style={{ flex: 1 }}><DashHead>your channels</DashHead></View><Button small kind="soft" icon="list" label="reorder" onPress={() => setOrder(true)} /></Row> : null}
          <ReorderSheet orgId={order ? id : null} open={order} onClose={() => { setOrder(false); chans.refetch(); }} />
          <DashBox>{(chans.data ?? []).map((ch, i) => <DashRow key={ch.id} first={!i} icon={ch.officers_only ? "lock" : "hash"} title={ch.name ?? "no name"} more={[ch.officers_only ? "officers only" : " "]} right={<Icon name="edit" size={14} color={c.muted} />} onPress={() => { setChNew(ch.name ?? ""); setChPick(ch); }} />)}</DashBox>
          <DashHead>add a channel</DashHead>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            <View style={{ flexGrow: 1, flexBasis: 190 }}><Field value={chName} onChangeText={setChName} maxLength={24} autoCapitalize="none" placeholder="rides, practice, e-board" /></View>
            <Chips options={[["all", "for everyone"], ["officers", "officers only"], ["threads", "threads, a title each"]] as const} value={chForum ? "threads" : chOfficers ? "officers" : "all"} onChange={(k) => { setChForum(k === "threads"); setChOfficers(k === "officers"); }} />
            <Button small label="add" disabled={chName.trim().length < 2} onPress={async () => { try { if (chForum) await api.createForumChannel(id, chName); else await api.createOrgChannel(id, chName, chOfficers); setChName(""); setChOfficers(false); setChForum(false); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel added"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
          <DashBox><DashRow first icon="people" title="a room for a few people" right={<Icon name="chevron" size={12} color={c.muted} />} onPress={() => setRoom(true)} /></DashBox>
          <Sheet open={room} onClose={() => setRoom(false)} title="a room for a few people" footer={<Button label="make it" disabled={rmName.trim().length < 2 || !Object.values(rmWho).some(Boolean)} onPress={async () => { try { await api.createOrgRoom(id, rmName, Object.keys(rmWho).filter((k) => rmWho[k]), rmDays ? new Date(Date.now() + rmDays * 864e5).toISOString() : null); setRmName(""); setRmWho({}); setRmDays(0); setRoom(false); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("made · it's in social for the people you picked"); } catch (e) { toast(friendlyError(e)); } }} />}>
            <Field value={rmName} onChangeText={setRmName} maxLength={24} autoCapitalize="none" placeholder="spring-trip" />
            <Chips options={[["0", "no end date"], ["7", "ends in a week"], ["30", "ends in a month"]] as const} value={String(rmDays) as "0"} onChange={(k) => setRmDays(Number(k) as 0 | 7 | 30)} />
            <View>{((q.data?.members ?? []) as any[]).filter((m) => m.user.id !== me.data!.id).map((m) => { const on = !!rmWho[m.user.id]; return <Pressable key={m.user.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setRmWho({ ...rmWho, [m.user.id]: !on })} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}><Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={28} /><T size={15} weight={on ? "bold" : "body"} asis style={{ flex: 1 }}>{m.user.full_name}</T>{on ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null}</Pressable>; })}</View>
          </Sheet>
          <Sheet open={!!chPick} onClose={() => setChPick(null)} title={`# ${chPick?.name ?? ""}`}>
            <Field value={chNew} onChangeText={setChNew} maxLength={24} autoCapitalize="none" placeholder="new channel name" />
            <Button label="rename" disabled={chNew.trim().length < 2} onPress={async () => { try { await api.renameOrgChannel(chPick!.id, chNew); setChPick(null); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("renamed"); } catch (e) { toast(friendlyError(e)); } }} />
            <Row gap={8}><Button small kind="soft" icon="chat" label="open it" onPress={() => { const t = chPick!.id; setChPick(null); router.push(`/chat/${t}`); }} />
            <Button small kind="soft" icon="trash" label="delete it" onPress={() => Alert.alert(`delete # ${chPick?.name}?`, "the messages in it go too", [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteOrgChannel(chPick!.id); setChPick(null); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel deleted"); } catch (e) { toast(friendlyError(e)); } } }])} /></Row>
          </Sheet>
        </>
      ) : tab === "insights" ? (
        <OrgInsightsView orgId={id} onAnnounce={onAnnounce} />
      ) : (
        <>
          <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 10 }}>
            <Field value={aTitle} onChangeText={setATitle} maxLength={120} placeholder="title, if it needs one" />
            <Field value={aBody} onChangeText={setABody} maxLength={2000} multiline placeholder="what do members need to know?" style={{ minHeight: 110 }} />
            <Row style={{ justifyContent: "flex-end" }}><Button small icon="send" label="send to every member" disabled={!aBody.trim()} loading={busy} onPress={async () => { setBusy(true); try { await api.orgAnnounce(id, aTitle, aBody); setATitle(""); setABody(""); qc.invalidateQueries({ queryKey: ["orgPosts", id] }); toast("sent to every member"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /></Row>
          </View>
          <DashBox><DashRow first icon="megaphone" title="campus news" right={<Icon name="chevron" size={12} color={c.muted} />} onPress={() => router.push(`/org/news/${id}`)} /></DashBox>
        </>
      )}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={`reply as ${o.name}`} sub={pick?.body}>
        <Field value={reply} onChangeText={setReply} maxLength={600} multiline placeholder="your reply" />
        <Button label="send reply" disabled={!reply.trim()} onPress={async () => { try { await api.replyOrgInbox(pick.id, reply); setPick(null); inbox.refetch(); toast("replied"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </Screen>
  );
}
