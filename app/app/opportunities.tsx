import { CAMPUS_COL, CampusMenu, Deck } from "@/components/CampusFrame";
import { pol } from "@/lib/frost";
import * as Linking from "expo-linking";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin, useMe, useMyOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

type Filter = "all" | "saved" | api.Opportunity["kind"];

/** Campus jobs, research spots, internships and volunteering. Orgs' officers and admins post;
 *  students save and apply through the link or email on the posting. */
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
export default function Opportunities() {
  const c = useColors();
  const toast = useToast();
  const [savedO, setSavedO] = useState<Record<string, boolean>>({});   // saving shows the moment you tap it
  const tagged = useQuery({ queryKey: ["taggedPosts", "opportunity"], queryFn: () => api.taggedPosts("opportunity") });
  const qc = useQueryClient();
  const me = useMe();
  const admin = useIsAdmin();
  const orgs = useMyOrgs();
  const q = useQuery({ queryKey: ["opportunities"], queryFn: api.opportunities });
  const [filter, setFilter] = useState<Filter>("all");
  const cats = useCampusCats();
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const officerOrgs = ((orgs.data ?? []) as any[]).filter((m) => m.role !== "member").map((m) => m.org);
  const canPost = !!admin.data || officerOrgs.length > 0;
  const [f, setF] = useState({ kind: "job" as api.Opportunity["kind"], title: "", who: "", pay: "", url: "", description: "", org: null as string | null });
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const [suggest, setSuggest] = useState(false);
  const [idea, setIdea] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["opportunities"] });
  const list = (q.data ?? []).filter((o) => filter === "all" || (filter === "saved" ? o.saved : o.kind === filter));

  const create = async () => {
    const url = f.url.trim();
    const apply_url = !url ? undefined : /^https:\/\//i.test(url) || /^mailto:/i.test(url) ? url : url.includes("@") ? "mailto:" + url : "https://" + url;
    setBusy(true);
    try {
      await api.createOpportunity({ org_id: f.org ?? (admin.data ? null : officerOrgs[0]?.id ?? null), kind: f.kind, title: f.title.trim(), who: f.who.trim(), pay: f.pay.trim() || undefined, apply_url, description: f.description.trim() || undefined });
      await refresh(); setAdd(false); setF({ kind: "job", title: "", who: "", pay: "", url: "", description: "", org: null }); toast("posted");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen width={CAMPUS_COL} beside={<CampusMenu current="opportunities" />} next={() => goCat(nextCat(cats, "opportunities"), true)} onLeave={exitCats} hero={<CatBanner current="opportunities" sub="campus jobs, research, internships" onBack={exitCats}
        stats={[`${(q.data ?? []).length} open`, ...((q.data ?? []).filter((o) => o.saved).length ? [`${(q.data ?? []).filter((o) => o.saved).length} saved`] : [])]}
        action={canPost ? { label: "post one", onPress: () => { setF({ ...f, who: officerOrgs[0]?.name ?? "", org: admin.data ? null : officerOrgs[0]?.id ?? null }); setAdd(true); } } : { label: "suggest one", onPress: () => setSuggest(true) }}
        tabs={{ options: [["all", "all"], ["job", "jobs"], ["research", "research"], ["volunteer", "volunteer"], ["saved", "saved"]] as [Filter, string][], value: (["all", "job", "research", "volunteer", "saved"] as Filter[]).includes(filter) ? filter : "all", onChange: setFilter }} />}>
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
      <Sheet open={suggest} onClose={() => setSuggest(false)} title="suggest an opportunity" sub="know a job, lab or volunteer spot students should see? tell us and we'll add it.">
        <Field value={idea} onChangeText={setIdea} placeholder="what is it and who's offering it?" maxLength={70} />
        <Button label="send it in" disabled={idea.trim().length < 4} onPress={async () => { try { await api.requestCommunity("opportunity: " + idea.trim()); setIdea(""); setSuggest(false); toast("thanks · we'll take a look"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      {/* posts students tagged "opportunity" from the + button */}
      {filter === "all" && (tagged.data ?? []).length ? (tagged.data ?? []).map((p) => (
        <Card key={p.id} onPress={() => router.push(`/post/${p.id}`)}>
          <T size={11.5} weight="black" color={c.roseInk}>from a student</T>
          <T size={17} weight="display" asis>{p.title}</T>
          {p.body ? <T size={13.5} color={c.muted2} asis lines={2}>{p.body}</T> : null}
          <T size={12} color={c.faint} asis>{p.author?.full_name ?? "someone"}</T>
        </Card>
      )) : null}
      {q.isLoading ? <Loading /> : !list.length && !(filter === "all" && (tagged.data ?? []).length) ? <Empty title={filter === "saved" ? "nothing saved yet" : "nothing posted yet"} sub={filter === "saved" ? undefined : "campus jobs, research and volunteering will show up here"} /> : <Deck min={330}>{list.map((o) => (
        <Card key={o.id} onPress={() => setOpen(open === o.id ? null : o.id)}>
          <Row style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={11.5} weight="black" color={c.roseInk}>{o.kind}{o.pay ? " · " : ""}<T size={11.5} weight="black" color={c.money} asis>{o.pay ?? ""}</T></T>
              <T size={17} weight="display" asis>{o.title}</T>
              <T size={13} color={c.muted2} asis>{o.who}{o.closes_at ? ` · closes ${new Date(o.closes_at + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}` : ""}</T>
            </View>
            <Pressable accessibilityLabel="Send to friends" hitSlop={10} onPress={() => setSharing({ title: `${o.title} · ${o.who}`, link: "/opportunities" })} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", ...pol(c, c.soft), marginRight: 6 }}><Icon name="send" size={16} color={c.ink} /></Pressable>
            <Pressable accessibilityLabel={o.saved ? "Remove from saved" : "Save"} hitSlop={10} onPress={async () => { const was = savedO[o.id] ?? !!o.saved; setSavedO((m) => ({ ...m, [o.id]: !was })); try { await api.saveOpportunity(o.id, !was); refresh(); } catch (e) { setSavedO((m) => ({ ...m, [o.id]: was })); toast(friendlyError(e)); } }} style={{ width: 40, height: 40, borderRadius: 20, ...pol(c, (savedO[o.id] ?? o.saved) ? c.ink : c.soft), alignItems: "center", justifyContent: "center" }}>
              <Icon name="save" size={17} color={(savedO[o.id] ?? o.saved) ? c.bg : c.ink} />
            </Pressable>
          </Row>
          {open === o.id ? (
            <>
              {o.description ? <T size={15} asis>{o.description}</T> : null}
              <Row>
                {o.apply_url ? <Button small icon="send" label={o.apply_url.startsWith("mailto:") ? "email to apply" : "apply"} style={{ flex: 1 }} onPress={() => Linking.openURL(o.apply_url!)} /> : <T size={13} color={c.muted2} style={{ flex: 1 }}>ask the poster how to apply</T>}
                {o.posted_by === me.data?.id || admin.data ? <Button small kind="outline" label="remove" onPress={async () => { try { await api.deleteOpportunity(o.id); refresh(); } catch (e) { toast(friendlyError(e)); } }} /> : null}
              </Row>
            </>
          ) : o.description ? <T size={13.5} color={c.muted2} asis lines={2}>{o.description}</T> : null}
        </Card>
      ))}</Deck>}
      <Sheet open={add} onClose={() => setAdd(false)} title="post an opportunity" sub="everyone at your school can see it">
        <Segmented options={[["job", "job"], ["research", "research"], ["internship", "intern"], ["volunteer", "volunteer"], ["other", "other"]]} value={f.kind} onChange={(v) => setF({ ...f, kind: v })} />
        {officerOrgs.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[...(admin.data ? [{ id: null, name: "not an org" }] : []), ...officerOrgs].map((o: any) => (
              <Pressable key={o.id ?? "none"} onPress={() => setF({ ...f, org: o.id, who: o.id ? o.name : f.who })} style={{ minHeight: 38, paddingHorizontal: 13, borderRadius: rad.xl, justifyContent: "center", ...pol(c, f.org === o.id ? c.ink : c.soft)}}><T size={13} weight="bold" asis color={f.org === o.id ? c.bg : c.ink}>{o.name}</T></Pressable>
            ))}
          </View>
        ) : null}
        <Field value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="title · e.g. front desk assistant" maxLength={80} />
        <Field value={f.who} onChangeText={(v) => setF({ ...f, who: v })} placeholder="who's hiring · office, lab or company" autoCapitalize="words" maxLength={60} />
        <Field value={f.pay} onChangeText={(v) => setF({ ...f, pay: v })} placeholder="pay · e.g. $16/hr, unpaid, stipend" maxLength={40} />
        <Field value={f.url} onChangeText={(v) => setF({ ...f, url: v })} placeholder="link or email to apply" autoCapitalize="none" keyboardType="url" />
        <Field value={f.description} onChangeText={(v) => setF({ ...f, description: v })} placeholder="what it involves, hours, who should apply" multiline maxLength={1500} style={{ minHeight: 110, paddingTop: 14 }} />
        <Button label="post" loading={busy} disabled={f.title.trim().length < 3 || f.who.trim().length < 2} onPress={create} />
      </Sheet>
    </Screen>
  );
}
