import { pol, polished, polishedInk } from "@/lib/frost";
import { ClubBasics } from "@/components/ClubBasics";
import { LinkInBio } from "@/components/LinkInBio";
import { OrgInsightsView } from "@/components/OrgInsights";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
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
  const chans = useQuery({ queryKey: ["orgChannels", id], queryFn: () => api.orgChannels(id), enabled: !!id });
  const [chName, setChName] = useState("");
  const [chOfficers, setChOfficers] = useState(false);
  const [chForum, setChForum] = useState(false);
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
              <Button icon="edit" label="edit the page" onPress={() => router.push(`/club-edit?id=${id}` as never)} />
            </View>
          </View>
          <View>
            {([
              // an owner who has gone quiet or won't pass the club on: officers ask, and rally's team can change who runs it
              ...(mine.role === "officer" ? [["ask for a new owner", "flag", () => Alert.alert("ask for a new owner?", "use this when the owner has left or won't hand the club over. when most officers ask, rally's team steps in. the owner isn't told who asked.", [{ text: "cancel", style: "cancel" as const }, { text: "ask", onPress: async () => { try { const r = await api.orgOwnerRequest(String(id)); toast(r.asked >= r.need ? "sent to rally's team" : `noted · ${r.asked} of ${r.need} officers needed`); } catch (e) { toast(friendlyError(e)); } } }])]] : [])] as [string, any, () => void][]).map(([l, icon, go]) => (
              <Pressable key={l} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, opacity: pressed ? 0.6 : 1 })}><Icon name={icon} size={17} color={c.ink} /><T size={15.5} style={{ flex: 1 }}>{l}</T><Icon name="chevron" size={12} color={c.muted} /></Pressable>))}
          </View>
        </>
      ) : tab === "inbox" ? (
        inbox.isLoading ? <Loading /> : !(inbox.data ?? []).length ? <Empty quiet title="nothing in the inbox" sub="questions students send from your page land here" /> : (inbox.data ?? []).map((m) => (
          <View key={m.id} style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 8 }}>
            <Row gap={8}><Avatar name={m.sender?.full_name ?? "?"} path={m.sender?.avatar_path} id={m.sender?.id} size={28} /><T size={13.5} weight="bold" asis style={{ flex: 1 }}>{m.sender?.full_name}</T><T size={11.5} color={c.faint}>{ago(m.created_at)}</T></Row>
            <T size={15} asis>{m.body}</T>
            {m.reply ? <View style={{ padding: 11, borderRadius: rad.md, borderTopRightRadius: 5, backgroundColor: c.soft }}><T size={11.5} weight="black" color={c.muted2}>{o.name} replied</T><T size={14.5} asis>{m.reply}</T></View>
              : <Button small label={`reply as ${o.name}`} onPress={() => { setReply(""); setPick(m); }} />}
          </View>
        ))
      ) : tab === "channels" ? (
        <>
          <T size={14} color={c.muted2}>channels are the rooms in your org's chat. everyone in the org is in each one unless it's officers only.</T>
          {(chans.data ?? []).map((ch) => (
            <Pressable key={ch.id} onPress={() => { setChNew(ch.name ?? ""); setChPick(ch); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              <T size={15.5} weight="black" asis style={{ flex: 1 }}># {ch.name}</T>
              {ch.officers_only ? <T size={12} weight="bold" color={c.roseInk}>officers only</T> : null}
              <Icon name="edit" size={15} color={c.muted} />
            </Pressable>
          ))}
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>add a channel</T>
          <Field value={chName} onChangeText={setChName} maxLength={24} autoCapitalize="none" placeholder="e.g. rides, practice, e-board" />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: chOfficers }} onPress={() => setChOfficers(!chOfficers)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
            <View style={{ width: 22, height: 22, borderRadius: rad.sm, ...(chOfficers ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{chOfficers ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
            <T size={14.5} weight="bold">officers only</T>
          </Pressable>
          {/* a threads channel: each topic gets a title and its own replies (rides, gear, questions) */}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: chForum }} onPress={() => { setChForum(!chForum); setChOfficers(false); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
            <View style={{ width: 22, height: 22, borderRadius: rad.sm, ...(chForum ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{chForum ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">threads</T><T size={12} color={c.muted2}>each topic gets a title and its own replies · good for rides, gear, questions</T></View>
          </Pressable>
          <Button label="add channel" disabled={chName.trim().length < 2} onPress={async () => { try { if (chForum) await api.createForumChannel(id, chName); else await api.createOrgChannel(id, chName, chOfficers); setChName(""); setChOfficers(false); setChForum(false); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel added · it's in social"); } catch (e) { toast(friendlyError(e)); } }} />
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 10 }}>or a room for a few people</T>
          <T size={13} color={c.muted2}>pick who's in it. give it an end date and it clears itself, for a trip or an event crew.</T>
          <Field value={rmName} onChangeText={setRmName} maxLength={24} autoCapitalize="none" placeholder="room name · e.g. spring-trip" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {((q.data?.members ?? []) as any[]).filter((m) => m.user.id !== me.data!.id).map((m) => { const on = !!rmWho[m.user.id]; return <Pressable key={m.user.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setRmWho({ ...rmWho, [m.user.id]: !on })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pol(c, on ? c.ink : c.soft)}}><T size={13} weight="bold" color={on ? c.bg : c.ink} asis>{m.user.full_name.split(" ")[0]}</T></Pressable>; })}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {([[0, "no end date"], [7, "ends in a week"], [30, "ends in a month"]] as const).map(([d, label]) => <Pressable key={d} accessibilityState={{ selected: rmDays === d }} onPress={() => setRmDays(d)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pol(c, rmDays === d ? c.ink : "transparent"), borderWidth: 1, borderColor: rmDays === d ? c.ink : c.line }}><T size={13} weight="bold" color={rmDays === d ? c.bg : c.ink}>{label}</T></Pressable>)}
          </View>
          <Button label="make the room" disabled={rmName.trim().length < 2 || !Object.values(rmWho).some(Boolean)} onPress={async () => { try { await api.createOrgRoom(id, rmName, Object.keys(rmWho).filter((k) => rmWho[k]), rmDays ? new Date(Date.now() + rmDays * 864e5).toISOString() : null); setRmName(""); setRmWho({}); setRmDays(0); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("room made · it's in social for the people you picked"); } catch (e) { toast(friendlyError(e)); } }} />
          <Sheet open={!!chPick} onClose={() => setChPick(null)} title={`# ${chPick?.name ?? ""}`}>
            <Field value={chNew} onChangeText={setChNew} maxLength={24} autoCapitalize="none" placeholder="new channel name" />
            <Button label="rename" disabled={chNew.trim().length < 2} onPress={async () => { try { await api.renameOrgChannel(chPick!.id, chNew); setChPick(null); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("renamed"); } catch (e) { toast(friendlyError(e)); } }} />
            <Button kind="outline" label="open this channel" onPress={() => { const t = chPick!.id; setChPick(null); router.push(`/chat/${t}`); }} />
            <Button kind="outline" label="delete channel and its messages" onPress={() => Alert.alert(`delete # ${chPick?.name}?`, "the messages in it go too", [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteOrgChannel(chPick!.id); setChPick(null); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel deleted"); } catch (e) { toast(friendlyError(e)); } } }])} />
          </Sheet>
        </>
      ) : tab === "insights" ? (
        <OrgInsightsView orgId={id} onAnnounce={onAnnounce} />
      ) : (
        <>
          <T size={14} color={c.muted2}>goes on your board and the campus feed, and every member gets a notification.</T>
          <Field value={aTitle} onChangeText={setATitle} maxLength={120} placeholder="title · optional" />
          <Field value={aBody} onChangeText={setABody} maxLength={2000} multiline placeholder="what do members need to know?" />
          <Button label="send to all members" disabled={!aBody.trim()} loading={busy} onPress={async () => { setBusy(true); try { await api.orgAnnounce(id, aTitle, aBody); setATitle(""); setABody(""); qc.invalidateQueries({ queryKey: ["orgPosts", id] }); toast("sent to every member"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
          <Pressable onPress={() => router.push(`/org/news/${id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
            <View style={{ flex: 1 }}><T size={15} weight="bold">campus news</T><T size={12.5} color={c.muted2}>{(q.data as any)?.news_cat || (q.data as any)?.kind === "official" ? "post news to the whole campus" : "ask to post news to the whole campus"}</T></View>
            <Icon name="chevron" size={15} color={c.muted2} />
          </Pressable>
        </>
      )}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={`reply as ${o.name}`} sub={pick?.body}>
        <Field value={reply} onChangeText={setReply} maxLength={600} multiline placeholder="your reply" />
        <Button label="send reply" disabled={!reply.trim()} onPress={async () => { try { await api.replyOrgInbox(pick.id, reply); setPick(null); inbox.refetch(); toast("replied"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </Screen>
  );
}
