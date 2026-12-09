import { OrgGoalEditor } from "@/components/LifePanel";
import { LinkInBio } from "@/components/LinkInBio";
import { igHandle } from "@/components/Instagram";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { OrgInsightsView } from "@/components/OrgInsights";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { OrgBanner } from "@/components/OrgBanner";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage, uploadVideo } from "@/lib/supabase";
import { Clip } from "@/components/Clip";
import { useColors, rad, fx } from "@/lib/theme";

const url = (u: string) => { const t = u.trim(); return !t ? "" : /^https?:\/\//i.test(t) ? t : "https://" + t; };

/** Officer tools: design the org's page, answer the inbox as the org, and send an announcement to every member. */
export default function OrgTools() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id, tab: tabIn } = useLocalSearchParams<{ id: string; tab?: string }>();
  const me = useMe();
  const q = useOrg(id);
  const inbox = useQuery({ queryKey: ["orgInbox", id], queryFn: () => api.orgInbox(id), enabled: !!id });
  const [tab, setTab] = useState<"page" | "inbox" | "announce" | "insights" | "channels">(tabIn === "announce" || tabIn === "inbox" ? tabIn : "page");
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
  const follows = useQuery({ queryKey: ["orgFollow", id], queryFn: () => api.orgFollow(id), enabled: !!id });
  const board = useQuery({ queryKey: ["orgPosts", id], queryFn: () => api.orgPosts(id), enabled: !!id });
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [page, setPage] = useState<api.OrgPage>({});
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState({ label: "", url: "" });
  const [pick, setPick] = useState<any | null>(null);
  const [reply, setReply] = useState("");
  const [aTitle, setATitle] = useState("");
  const [aBody, setABody] = useState("");
  const [vidBusy, setVidBusy] = useState(false);
  const o = q.data?.org as any;
  useEffect(() => { if (o) { setTagline(o.tagline ?? ""); setAbout(o.about ?? ""); setPage((o.page ?? {}) as api.OrgPage); } }, [o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o || !me.data) return <Screen title=""><Loading /></Screen>;
  const mine = ((q.data?.members ?? []) as any[]).find((m) => m.user.id === me.data!.id);
  if (!mine || mine.role === "member") return <Screen title="org tools"><Empty quiet title="officers only" sub="ask an officer to give you a role" /></Screen>;
  const photo = async (folder: string) => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    return r.canceled ? null : uploadImage("media", r.assets[0].uri, folder);
  };
  const save = async (next: api.OrgPage = page) => {
    setBusy(true);
    try { await api.updateOrgPage(id, tagline, about, next); setPage(next); qc.invalidateQueries({ queryKey: ["org", id] }); toast("page saved"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const links = page.links ?? [], gallery = page.gallery ?? [];
  const move = (i: number, d: number) => { const l = [...links]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setPage({ ...page, links: l }); };
  const waiting = (inbox.data ?? []).filter((m) => !m.reply).length;
  const label = { marginTop: 6 } as const;
  return (
    <Screen title={o.name}>
      <Pressable onPress={() => router.push(`/org/news/${id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
        <View style={{ flex: 1 }}><T size={15} weight="bold">campus news</T><T size={12.5} color={c.muted2}>{(q.data as any)?.news_cat || (q.data as any)?.kind === "official" ? "post news to the whole campus" : "ask to post news to the whole campus"}</T></View>
        <Icon name="chevron" size={15} color={c.muted2} />
      </Pressable>
      <Segmented look="tabs" options={[["page", "page"], ["inbox", waiting ? `inbox · ${waiting}` : "inbox"], ["announce", "announce"], ["channels", "channels"], ["insights", "insights"]]} value={tab} onChange={(v) => setTab(v as typeof tab)} />
      {tab === "page" ? (
        <>
          <Pressable accessibilityLabel="Change banner" onPress={async () => { try { const p = await photo("org-banner"); if (p) await save({ ...page, banner_path: p }); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 120, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
            <OrgBanner org={o} banner={page.banner_path} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 34, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="camera" size={15} color={fx.ink} /><T size={13} weight="bold" color={fx.ink}>{page.banner_path ? "change banner" : "add a banner"}</T></View>
          </Pressable>
          {/* without its own banner the page uses the logo (and follows it when the logo changes) */}
          <Row style={{ marginTop: -4, paddingHorizontal: 4, justifyContent: "space-between" }}>
            <T size={12} color={c.muted2}>{page.banner_path ? "your banner" : "made from your logo until you add one"}</T>
            {page.banner_path ? <T size={12.5} weight="bold" color={c.roseInk} onPress={async () => { try { await save({ ...page, banner_path: null as any }); } catch (e) { toast(friendlyError(e)); } }}>remove · use the logo</T> : null}
          </Row>
          <T size={13} weight="black" color={c.muted2} style={label}>tagline</T>
          <Field value={tagline} onChangeText={setTagline} maxLength={40} placeholder="one line about the org" />
          <T size={13} weight="black" color={c.muted2} style={label}>about</T>
          <Field value={about} onChangeText={setAbout} maxLength={2000} multiline placeholder="what you do, when you meet, who should join" />
          <T size={13} weight="black" color={c.muted2} style={label}>main button</T>
          <Field value={page.cta_label ?? ""} onChangeText={(v) => setPage({ ...page, cta_label: v })} maxLength={24} placeholder="button text · e.g. sign up for tryouts" />
          <Field value={page.cta_url ?? ""} onChangeText={(v) => setPage({ ...page, cta_url: v })} autoCapitalize="none" placeholder="where it goes · a link" />
          <T size={13} weight="black" color={c.muted2} style={label}>about-us video</T>
          <Field value={page.video_url ?? ""} onChangeText={(v) => setPage({ ...page, video_url: v })} autoCapitalize="none" placeholder="a youtube or other video link" />
          <T size={13} weight="black" color={c.muted2} style={label}>instagram</T>
          <Field value={page.instagram ?? ""} onChangeText={(v) => setPage({ ...page, instagram: v })} autoCapitalize="none" autoCorrect={false} placeholder="@yourclub" />
          <T size={13} weight="black" color={c.muted2} style={label}>quick links</T>
          <T size={12.5} color={c.muted2}>the first thing on your page, like a link in bio: sign-ups, dues, the group chat, merch. the top one stands out. up to 6.</T>
          {links.map((l, i) => (
            <Row key={l.url + i} gap={6} style={{ padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{l.label}</T><T size={12} color={c.muted2} asis lines={1}>{l.url}</T></View>
              <Pressable accessibilityLabel="Move up" hitSlop={8} onPress={() => move(i, -1)} style={{ transform: [{ rotate: "-90deg" }], opacity: i ? 1 : 0.3 }}><Icon name="chevron" size={15} color={c.ink} /></Pressable>
              <Pressable accessibilityLabel="Move down" hitSlop={8} onPress={() => move(i, 1)} style={{ transform: [{ rotate: "90deg" }], opacity: i < links.length - 1 ? 1 : 0.3 }}><Icon name="chevron" size={15} color={c.ink} /></Pressable>
              <Pressable accessibilityLabel="Remove link" hitSlop={8} onPress={() => setPage({ ...page, links: links.filter((_, k) => k !== i) })}><Icon name="trash" size={16} color={c.muted2} /></Pressable>
            </Row>
          ))}
          {links.length < 6 ? (
            <Row gap={6}>
              <View style={{ flex: 1 }}><Field value={link.label} onChangeText={(v) => setLink({ ...link, label: v })} maxLength={30} placeholder="label" /></View>
              <View style={{ flex: 1.4 }}><Field value={link.url} onChangeText={(v) => setLink({ ...link, url: v })} autoCapitalize="none" placeholder="link" /></View>
              <Pressable accessibilityLabel="Add link" disabled={!link.label.trim() || !link.url.trim()} onPress={() => { setPage({ ...page, links: [...links, { label: link.label.trim(), url: url(link.url) }] }); setLink({ label: "", url: "" }); }} style={{ width: 46, height: 46, borderRadius: rad.md, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", opacity: !link.label.trim() || !link.url.trim() ? 0.35 : 1 }}><Icon name="plus" size={18} color={c.bg} /></Pressable>
            </Row>
          ) : null}
          <T size={13} weight="black" color={c.muted2} style={label}>video</T>
          {page.video_path ? (
            <View style={{ gap: 6 }}>
              <Clip uri={publicUrl("media", page.video_path)!} />
              <Pressable onPress={() => setPage({ ...page, video_path: undefined })}><T size={13} weight="bold" color={c.muted2}>remove video</T></Pressable>
            </View>
          ) : (
            <Button small kind="outline" icon="camera" label={vidBusy ? "uploading…" : "add a video · up to a minute"} loading={vidBusy} onPress={async () => {
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], videoMaxDuration: 60, quality: 0.7 });
              if (r.canceled) return;
              const a = r.assets[0];
              if ((a.duration ?? 0) > 61_000) { toast("keep it under a minute"); return; }
              setVidBusy(true);
              try { const v = await uploadVideo(a.uri, "org-video", a.mimeType); setPage({ ...page, video_path: v }); toast("video added · save the page to publish it"); } catch (e) { toast(friendlyError(e)); } finally { setVidBusy(false); }
            }} />
          )}
          <T size={13} weight="black" color={c.muted2} style={label}>your page</T>
          <Pressable accessibilityRole="button" onPress={() => router.push(`/org/${id}?edit=1` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
            <View style={{ width: 40, height: 40, borderRadius: rad.sm, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={17} color={c.bg} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="bold">build your page</T><T size={12.5} color={c.muted2}>blocks, sub-pages, photos, the team, colours · right on the page</T></View>
            <Icon name="chevron" size={12} color={c.muted} />
          </Pressable>
          <LinkInBio orgId={String(id)} name={o.name} />
          <OrgGoalEditor orgId={String(id)} />
          <T size={13} weight="black" color={c.muted2} style={label}>gallery</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {gallery.map((g) => (
              <Pressable key={g} accessibilityLabel="Remove photo" onLongPress={() => setPage({ ...page, gallery: gallery.filter((x) => x !== g) })} style={{ width: "31%", aspectRatio: 1, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft }}><Image source={{ uri: publicUrl("media", g)! }} style={{ flex: 1 }} contentFit="cover" /></Pressable>
            ))}
            {gallery.length < 9 ? <Pressable accessibilityLabel="Add gallery photo" onPress={async () => { try { const p = await photo("org-gallery"); if (p) setPage({ ...page, gallery: [...gallery, p] }); } catch (e) { toast(friendlyError(e)); } }} style={{ width: "31%", aspectRatio: 1, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={20} color={c.muted2} /></Pressable> : null}
          </View>
          {gallery.length ? <T size={12} color={c.muted2}>hold a photo to remove it</T> : null}
          <Button label="save page" loading={busy} onPress={() => save({ ...page, cta_url: url(page.cta_url ?? ""), video_url: url(page.video_url ?? ""), instagram: igHandle(page.instagram) ?? undefined })} />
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
            <Pressable key={ch.id} onPress={() => { setChNew(ch.name ?? ""); setChPick(ch); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
              <T size={15.5} weight="black" asis style={{ flex: 1 }}># {ch.name}</T>
              {ch.officers_only ? <T size={12} weight="bold" color={c.roseInk}>officers only</T> : null}
              <Icon name="edit" size={15} color={c.muted} />
            </Pressable>
          ))}
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>add a channel</T>
          <Field value={chName} onChangeText={setChName} maxLength={24} autoCapitalize="none" placeholder="e.g. rides, practice, e-board" />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: chOfficers }} onPress={() => setChOfficers(!chOfficers)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
            <View style={{ width: 22, height: 22, borderRadius: rad.sm, borderWidth: 1.5, borderColor: chOfficers ? c.ink : c.line, backgroundColor: chOfficers ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{chOfficers ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
            <T size={14.5} weight="bold">officers only</T>
          </Pressable>
          {/* a threads channel: each topic gets a title and its own replies (rides, gear, questions) */}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: chForum }} onPress={() => { setChForum(!chForum); setChOfficers(false); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
            <View style={{ width: 22, height: 22, borderRadius: rad.sm, borderWidth: 1.5, borderColor: chForum ? c.ink : c.line, backgroundColor: chForum ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{chForum ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">threads</T><T size={12} color={c.muted2}>each topic gets a title and its own replies · good for rides, gear, questions</T></View>
          </Pressable>
          <Button label="add channel" disabled={chName.trim().length < 2} onPress={async () => { try { if (chForum) await api.createForumChannel(id, chName); else await api.createOrgChannel(id, chName, chOfficers); setChName(""); setChOfficers(false); setChForum(false); chans.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("channel added · it's in social"); } catch (e) { toast(friendlyError(e)); } }} />
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 10 }}>or a room for a few people</T>
          <T size={13} color={c.muted2}>pick who's in it. give it an end date and it clears itself, for a trip or an event crew.</T>
          <Field value={rmName} onChangeText={setRmName} maxLength={24} autoCapitalize="none" placeholder="room name · e.g. spring-trip" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {((q.data?.members ?? []) as any[]).filter((m) => m.user.id !== me.data!.id).map((m) => { const on = !!rmWho[m.user.id]; return <Pressable key={m.user.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setRmWho({ ...rmWho, [m.user.id]: !on })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}><T size={13} weight="bold" color={on ? c.bg : c.ink} asis>{m.user.full_name.split(" ")[0]}</T></Pressable>; })}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {([[0, "no end date"], [7, "ends in a week"], [30, "ends in a month"]] as const).map(([d, label]) => <Pressable key={d} accessibilityState={{ selected: rmDays === d }} onPress={() => setRmDays(d)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: rmDays === d ? c.ink : "transparent", borderWidth: 1, borderColor: rmDays === d ? c.ink : c.line }}><T size={13} weight="bold" color={rmDays === d ? c.bg : c.ink}>{label}</T></Pressable>)}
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
        <OrgInsightsView orgId={id} onAnnounce={() => setTab("announce")} />
      ) : (
        <>
          <T size={14} color={c.muted2}>goes on your board and the campus feed, and every member gets a notification.</T>
          <Field value={aTitle} onChangeText={setATitle} maxLength={120} placeholder="title · optional" />
          <Field value={aBody} onChangeText={setABody} maxLength={2000} multiline placeholder="what do members need to know?" />
          <Button label="send to all members" disabled={!aBody.trim()} loading={busy} onPress={async () => { setBusy(true); try { await api.orgAnnounce(id, aTitle, aBody); setATitle(""); setABody(""); qc.invalidateQueries({ queryKey: ["orgPosts", id] }); toast("sent to every member"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
        </>
      )}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={`reply as ${o.name}`} sub={pick?.body}>
        <Field value={reply} onChangeText={setReply} maxLength={600} multiline placeholder="your reply" />
        <Button label="send reply" disabled={!reply.trim()} onPress={async () => { try { await api.replyOrgInbox(pick.id, reply); setPick(null); inbox.refetch(); toast("replied"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </Screen>
  );
}
