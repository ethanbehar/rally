import { router, useLocalSearchParams } from "expo-router";
import { UsagePanel } from "@/components/UsagePanel";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ActionList, Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin, useModOrgs, useModQueue } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import * as ImagePicker from "expo-image-picker";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const REASON: Record<api.ReportReason, string> = { photo: "not their photo", name: "not their real name", not_student: "not a student", harassment: "harassment", spam: "spam", unsafe: "unsafe", other: "other" };
const LINK: Partial<Record<api.ModReport["target_type"], string>> = { profile: "/u/", event: "/event/", post: "/post/", task: "/task/", org: "/org/" };

/** Moderation for people in the admins table: reports and new orgs. */
export default function Admin() {
  const c = useColors();
  const toast = useToast();
  const { tab: tabIn } = useLocalSearchParams<{ tab?: string }>();
  const [allowOpen, setAllowOpen] = useState(false);
  const [allowAddr, setAllowAddr] = useState("");
  const [allowWhy, setAllowWhy] = useState("");
  const allowed = useQuery({ queryKey: ["allowedEmails"], queryFn: api.allowedEmails });
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const [tab, setTab] = useState<"reports" | "orgs" | "news" | "usage">(tabIn === "news" || tabIn === "orgs" || tabIn === "usage" ? tabIn : "reports");
  const [picked, setPicked] = useState<api.ModReport | null>(null);
  const news = useQuery({ queryKey: ["modNews"], queryFn: api.modNews });
  const [asCat, setAsCat] = useState<Record<string, string>>({});
  const openNews = (news.data?.requests ?? []).filter((r) => r.open).length;
  const queue = useModQueue();
  const orgs = useModOrgs();
  if (admin.isLoading) return <Screen title="moderation"><Loading /></Screen>;
  if (!admin.data) return <Screen title="moderation"><Empty title="admins only" /></Screen>;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); qc.invalidateQueries({ queryKey: ["modQueue"] }); qc.invalidateQueries({ queryKey: ["modOrgs"] }); toast(ok); } catch (e) { toast(friendlyError(e)); }
    setPicked(null);
  };
  // one row per reported thing, newest first
  const seen = new Set<string>();
  const reports = (queue.data ?? []).filter((r) => { const k = r.target_type + r.target_id; if (seen.has(k)) return false; seen.add(k); return true; });

  return (
    <Screen title="moderation">
      <Button kind="soft" icon="addfriend" label="let someone in without a school email" onPress={() => setAllowOpen(true)} />
      <Sheet open={allowOpen} onClose={() => setAllowOpen(false)} title="let someone in" sub="for a partner, advisor or reviewer. they sign in with this exact address and join your school.">
        <Field value={allowAddr} onChangeText={setAllowAddr} placeholder="their email address" autoCapitalize="none" keyboardType="email-address" />
        <Field value={allowWhy} onChangeText={setAllowWhy} placeholder="who is this? · optional" maxLength={60} />
        <Button label="let them in" disabled={!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(allowAddr.trim())} onPress={async () => { try { await api.allowEmail(allowAddr, allowWhy); setAllowAddr(""); setAllowWhy(""); allowed.refetch(); toast("done · they can sign in now"); } catch (e) { toast(friendlyError(e)); } }} />
        {(allowed.data ?? []).map((a) => (
          <Row key={a.email}>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{a.email}</T>{a.note ? <T size={12.5} color={c.muted2} asis lines={1}>{a.note}</T> : null}</View>
            <Button small kind="outline" label="remove" onPress={async () => { try { await api.disallowEmail(a.email); allowed.refetch(); toast("removed · they can't make a new account"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        ))}
      </Sheet>
      <Button kind="soft" icon="camera" label="set the school's banner photo" onPress={async () => {
        try {
          const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.85 });
          if (r.canceled) return;
          await api.setSchoolBanner(await uploadImage("media", r.assets[0].uri, "banners"));
          qc.invalidateQueries({ queryKey: ["school"] }); toast("school banner updated · it shows behind the campus and home headers");
        } catch (e) { toast(friendlyError(e)); }
      }} />
      <Segmented look="tabs" options={[["reports", `reports${reports.length ? " · " + reports.length : ""}`], ["orgs", `new orgs${orgs.data?.length ? " · " + orgs.data.length : ""}`], ["news", `news${openNews ? " · " + openNews : ""}`], ["usage", "usage"]]} value={tab} onChange={setTab} />
      {tab === "usage" ? <UsagePanel /> : tab === "news" ? (
        news.isLoading ? <Loading /> : (
          <>
            <T size={13} weight="black" color={c.muted2}>requests to post news</T>
            {!(news.data?.requests ?? []).length ? <Empty title="no requests" sub="orgs ask from their org tools" /> : (news.data?.requests ?? []).map((r) => {
              const a = asCat[r.id] ?? r.category;
              return (
                <Card key={r.id}>
                  <Row gap={10}>
                    <Avatar name={r.name} path={r.logo_path} size={36} square bg={r.color ?? undefined} />
                    <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{r.name}</T><T size={12} color={c.muted2}>{r.members} members · {r.officers} officers · {ago(r.created_at)}</T></View>
                  </Row>
                  <T size={12.5} weight="black" color={c.roseInk}>asks for {api.newsCatLabel(r.category)}</T>
                  <T size={14} asis>{r.why}</T>
                  {r.open ? (
                    <>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                        {api.NEWS_CATS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: a === k }} onPress={() => setAsCat({ ...asCat, [r.id]: k })} style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: "center", borderWidth: 1, borderColor: a === k ? c.ink : c.line }}><T size={12.5} weight={a === k ? "bold" : "semi"} color={a === k ? c.ink : c.muted2}>{label}</T></Pressable>)}
                      </View>
                      <Row gap={8}>
                        <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={async () => { try { await api.decideNews(r.id, false); news.refetch(); toast(`declined · ${r.name} was told`); } catch (e) { toast(friendlyError(e)); } }} />
                        <Button small label={a !== r.category ? `approve as ${api.newsCatLabel(a)}` : "approve"} style={{ flex: 2 }} onPress={async () => { try { await api.decideNews(r.id, true, a); news.refetch(); toast(`${r.name} can post ${api.newsCatLabel(a)}`); } catch (e) { toast(friendlyError(e)); } }} />
                      </Row>
                    </>
                  ) : <T size={12.5} weight="bold" color={r.status === "ok" ? c.muted2 : c.roseInk}>{r.status === "ok" ? `approved · ${api.newsCatLabel(r.category)}` : "declined"}</T>}
                </Card>
              );
            })}
            <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>who can post news</T>
            {!(news.data?.have ?? []).length ? <T size={13.5} color={c.muted2}>no one yet</T> : (news.data?.have ?? []).map((o) => (
              <Row key={o.id} gap={10}>
                <Avatar name={o.name} path={o.logo_path} size={32} square bg={o.color ?? undefined} />
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{o.name}</T><T size={12} color={c.muted2}>{api.newsCatLabel(o.cat)}{o.official ? " · official org" : ""}</T></View>
                {o.official ? null : <Button small kind="outline" label="remove" onPress={async () => { try { await api.revokeNews(o.id); news.refetch(); toast(`news access removed · ${o.name}`); } catch (e) { toast(friendlyError(e)); } }} />}
              </Row>
            ))}
          </>
        )
      ) : tab === "reports" ? (
        queue.isLoading ? <Loading /> : !reports.length ? <Empty title="all clear" sub="no open reports" /> : reports.map((r) => (
          <Card key={r.id} onPress={() => setPicked(r)}>
            <Row><T size={12.5} weight="black" color={c.roseInk} style={{ flex: 1 }}>{r.target_type} · {REASON[r.reason]}{r.report_count > 1 ? ` · ${r.report_count} reports` : ""}</T><T size={11.5} color={c.faint}>{ago(r.created_at)}</T></Row>
            <T size={15} weight="bold" asis lines={3}>{r.summary ?? "(removed)"}</T>
            {r.details ? <T size={13} color={c.muted2} asis>{r.details}</T> : null}
            <T size={12} color={c.muted2} asis>reported by {r.reporter ?? "a deleted account"}</T>
          </Card>
        ))
      ) : (
        orgs.isLoading ? <Loading /> : !orgs.data?.length ? <Empty title="no orgs waiting" /> : orgs.data.map((o) => (
          <Card key={o.id}>
            <Row>
              <Avatar name={o.name} path={o.logo_path} size={44} square bg={o.color} />
              <View style={{ flex: 1 }}><T size={15} weight="black" asis>{o.name}</T><T size={12.5} color={c.muted2}>{o.kind} · {o.category}</T></View>
            </Row>
            {o.tagline ? <T size={14} asis>{o.tagline}</T> : null}
            <Row>
              <Button small kind="outline" label="view" style={{ flex: 1 }} onPress={() => router.push(`/org/${o.id}`)} />
              <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={() => run(() => api.modReviewOrg(o.id, false), "declined")} />
              <Button small label="approve" style={{ flex: 1 }} onPress={() => run(() => api.modReviewOrg(o.id, true), `${o.name} is live`)} />
            </Row>
          </Card>
        ))
      )}
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? REASON[picked.reason] : ""} sub={picked?.summary ?? undefined}>
        <ActionList items={[
          ...(picked && LINK[picked.target_type] ? [{ label: "open it", onPress: () => { const p = picked; setPicked(null); router.push((LINK[p.target_type] + p.target_id) as never); } }] : []),
          { label: "dismiss · nothing wrong", onPress: () => run(() => api.modResolve(picked!.id, "dismiss"), "dismissed") },
          { label: picked?.target_type === "profile" ? "hide their photo or name" : "remove it", danger: true, onPress: () => run(() => api.modResolve(picked!.id, "hide"), "removed") },
          { label: "remove and pause the account", danger: true, onPress: () => run(() => api.modResolve(picked!.id, "suspend"), "account paused") },
        ]} />
        <T size={12} color={c.muted2}>paused accounts can't post or message and are hidden from everyone · undo with mod_unsuspend in the database</T>
      </Sheet>
    </Screen>
  );
}
