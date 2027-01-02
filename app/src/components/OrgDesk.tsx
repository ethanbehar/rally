import { useWide } from "@/lib/wide";
import { ClubBasics } from "@/components/ClubBasics";
import { LinkInBio } from "@/components/LinkInBio";
import { OrgInsightsView } from "@/components/OrgInsights";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Chips } from "@/components/Chips";
import { DashBox, DashHead, DashRow, SideCard, Two } from "@/components/DashRow";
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
      ) : tab === "inbox" ? (inbox.isLoading ? <Loading /> : <Questions list={inbox.data ?? []} name={o.name} handled={handled} again={() => void inbox.refetch()} />
      ) : tab === "channels" ? (
        <>
          <Two main={<>
          {/* the board is always first and photos second, when the club has it. the rest go in whatever order the club likes */}
          <DashBox><DashRow first icon="save" title="board" more={["always first"]} /><DashRow icon="camera" title="photos" more={["always second"]} right={<Toggle accessibilityLabel="Photos channel" value={!(q.data?.org as { photos_off?: boolean } | undefined)?.photos_off} onValueChange={async (on) => { try { await wsPhotos(id, on); qc.invalidateQueries({ queryKey: ["org", id] }); } catch (e) { toast(friendlyError(e)); } }} />} /></DashBox>
          {(chans.data ?? []).length > 1 ? <Row style={{ minHeight: 34 }}><View style={{ flex: 1 }}><DashHead>your channels</DashHead></View><Button small kind="soft" icon="list" label="reorder" onPress={() => setOrder(true)} /></Row> : null}
          <ReorderSheet orgId={order ? id : null} open={order} onClose={() => { setOrder(false); chans.refetch(); }} />
          <DashBox>{(chans.data ?? []).map((ch, i) => <DashRow key={ch.id} first={!i} icon={ch.officers_only ? "lock" : "hash"} title={ch.name ?? "no name"} more={[ch.officers_only ? "officers only" : " "]} right={<Icon name="edit" size={14} color={c.muted} />} onPress={() => { setChNew(ch.name ?? ""); setChPick(ch); }} />)}</DashBox>
          </>} side={<SideCard title="add a channel"><View style={{ gap: 10 }}>
            <View><Field value={chName} onChangeText={setChName} maxLength={24} autoCapitalize="none" placeholder="rides, practice, e-board" /></View>
            <Chips options={[["all", "for everyone"], ["officers", "officers only"], ["threads", "threads, a title each"]] as const} value={chForum ? "threads" : chOfficers ? "officers" : "all"} onChange={(k) => { setChForum(k === "threads"); setChOfficers(k === "officers"); }} />
            <Button small label="add" disabled={chName.trim().length < 2} onPress={async () => { try { if (chForum) await api.createForumChannel(id, chName); else await api.createOrgChannel(id, chName, chOfficers); setChName(""); setChOfficers(false); setChForum(false); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel added"); } catch (e) { toast(friendlyError(e)); } }} />
          <Button small kind="soft" icon="people" label="a room for a few people" onPress={() => setRoom(true)} /></View></SideCard>} />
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
        <Two main={<>
          <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 10 }}>
            <Field value={aTitle} onChangeText={setATitle} maxLength={120} placeholder="title, if it needs one" />
            <Field value={aBody} onChangeText={setABody} maxLength={2000} multiline placeholder="what do members need to know?" style={{ minHeight: 110 }} />
            <Row style={{ justifyContent: "flex-end" }}><Button small icon="send" label="send to every member" disabled={!aBody.trim()} loading={busy} onPress={async () => { setBusy(true); try { await api.orgAnnounce(id, aTitle, aBody); setATitle(""); setABody(""); qc.invalidateQueries({ queryKey: ["orgPosts", id] }); toast("sent to every member"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /></Row>
          </View>
          <DashBox><DashRow first icon="megaphone" title="campus news" right={<Icon name="chevron" size={12} color={c.muted} />} onPress={() => router.push(`/org/news/${id}`)} /></DashBox>
        </>} side={<SentBefore id={id} />} />
      )}
    </Screen>
  );
}

type Asked = { id: string; body: string; reply?: string | null; handled_at?: string | null; created_at: string; sender?: { id: string; full_name: string; avatar_path: string | null } | null };
/** what people asked the club. a computer keeps the one you're answering open beside the list; a phone opens it */
function Questions({ list, name, handled, again }: { list: Asked[]; name: string; handled: (q: string, on: boolean) => Promise<void>; again: () => void }) {
  const c = useColors(), toast = useToast(), wide = useWide(), [at, setAt] = useState<string | null>(null), [words, setWords] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), open = list.filter((m) => !m.reply && !m.handled_at), past = list.filter((m) => m.reply || m.handled_at);
  const one = list.find((m) => m.id === at) ?? (wide ? open[0] ?? list[0] : undefined);
  if (!list.length) return <Empty quiet title="no questions yet" />;
  const send = async () => { if (!one) return; setBusy(true); try { await api.replyOrgInbox(one.id, (words[one.id] ?? "").trim()); setWords({ ...words, [one.id]: "" }); setAt(null); again(); toast("replied"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const rows = (g: Asked[]) => <DashBox>{g.map((m, i) => { const on = wide && one?.id === m.id; return (
    <Pressable key={m.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setAt(m.id)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: on || st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <Avatar name={m.sender?.full_name ?? "?"} path={m.sender?.avatar_path} id={m.sender?.id} size={32} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}><Row gap={8}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.sender?.full_name}</T><T size={13} color={c.muted2}>{ago(m.created_at)}</T></Row><T size={14.5} asis lines={1} color={m.reply || m.handled_at ? c.muted2 : c.ink}>{m.body}</T></View>
      <Star kind="question" id={m.id} title={m.body} />
    </Pressable>); })}</DashBox>;
  const body = one ? <View style={{ gap: 14 }}>
    <T size={17} asis style={{ lineHeight: 25 }}>{one.body}</T>
    {one.reply ? <View style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.soft, gap: 3 }}><T size={13} weight="bold" color={c.muted2} asis>{name}</T><T size={15} asis style={{ lineHeight: 22 }}>{one.reply}</T></View>
      : one.handled_at ? <Row gap={10}><T size={14.5} color={c.muted2} style={{ flex: 1 }}>dealt with, no reply sent</T><Button small kind="soft" label="open it again" onPress={() => void handled(one.id, false)} /></Row>
      : <><Field value={words[one.id] ?? ""} onChangeText={(t) => setWords({ ...words, [one.id]: t })} maxLength={600} multiline placeholder={`reply as ${name}`} style={{ minHeight: 120 }} /><Row gap={8} style={{ justifyContent: "flex-end" }}><Button small kind="soft" label="no reply needed" onPress={() => { setAt(null); void handled(one.id, true); }} /><Button small icon="send" label="send reply" loading={busy} disabled={!(words[one.id] ?? "").trim()} onPress={() => void send()} /></Row></>}
  </View> : null;
  const all = <>{open.length ? <DashHead>to answer</DashHead> : null}{open.length ? rows(open) : null}{past.length ? <DashHead>answered</DashHead> : null}{past.length ? rows(past) : null}</>;
  return wide ? <Two even main={all} side={one ? <SideCard title={one.sender?.full_name?.toLowerCase() ?? ""} right={<Button small kind="soft" label="profile" onPress={() => router.push(`/u/${one.sender?.id}` as never)} />}>{body}</SideCard> : null} /> : <>{all}<Sheet open={!!one} onClose={() => setAt(null)} title={one?.sender?.full_name ?? ""}>{body}</Sheet></>;
}
/** what the club told everyone lately */
function SentBefore({ id }: { id: string }) {
  const c = useColors(), q = useQuery({ queryKey: ["orgPosts", id], queryFn: () => api.orgPosts(id) }), list = ((q.data ?? []) as { id: string; title?: string | null; body?: string | null; created_at: string }[]).slice(0, 8);
  return list.length ? <SideCard title="sent before"><View>{list.map((x) => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push(`/post/${x.id}` as never)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x.title || x.body}</T><T size={13} color={c.muted2}>{ago(x.created_at)}</T></Pressable>)}</View></SideCard> : null;
}
