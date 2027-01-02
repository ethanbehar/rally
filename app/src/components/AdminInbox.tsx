// Everything waiting on the team, newest first, in one list: what it is, who it's from, and the buttons to deal with it
// right there. Nothing to open unless you need to see more.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Empty, Loading, Row, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { adminClubAsks, adminClubAskApprove, adminClubAskNo } from "@/lib/api/claims";
import { ProofShot } from "@/components/ProofLine";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Item = { key: string; at: string; kind: string; icon: IconName; tint: "pink" | "blue" | "butter" | "sage" | "tan"; title: string; by?: string | null; more?: string | null; pic?: string | null; /** a private screenshot */ shot?: string | null; open?: () => void; yes?: [string, () => Promise<unknown>]; no?: [string, () => Promise<unknown>] };
const SAID: Record<string, string> = { place: "missing place", deal: "deal", deal_ended: "a deal stopped working", idea: "idea for campus", app: "idea for rally", bug: "bug", other: "note" };
export function AdminInbox({ full, onReport, onTab }: { /** an admin, not a campus mod */ full: boolean; onReport: (r: api.ModReport) => void; onTab: (t: string) => void }) {
  const c = useColors(), qc = useQueryClient(), toast = useToast(), [busy, setBusy] = useState(""), [show, setShow] = useState<string | null>(null);
  const reports = useQuery({ queryKey: ["modQueue"], queryFn: api.modQueue, refetchInterval: 60_000 }), orgs = useQuery({ queryKey: ["modOrgs"], queryFn: api.modPendingOrgs }), news = useQuery({ queryKey: ["modNews"], queryFn: api.modNews }), ras = useQuery({ queryKey: ["raRequests"], queryFn: api.raRequests });
  const draw = useQuery({ queryKey: ["drawingsPending"], queryFn: api.drawingsPending }), tips = useQuery({ queryKey: ["tips"], queryFn: api.tipsList }), ideas = useQuery({ queryKey: ["campusSuggestions"], queryFn: api.campusSuggestions }), asks = useQuery({ queryKey: ["clubAsks"], queryFn: adminClubAsks, enabled: full });
  const X = (x: unknown) => x as Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
  const list: Item[] = [
    ...(reports.data ?? []).map((r): Item => ({ key: "r" + r.id, at: r.created_at, kind: `reported ${r.target_type.replace("_", " ")}`, icon: "flag", tint: "pink", title: r.summary ?? "(removed)", by: X(r).owner_name, more: r.details, pic: r.image_path, open: () => onReport(r), yes: ["look", async () => onReport(r)] })),
    ...(orgs.data ?? []).map((o): Item => ({ key: "o" + o.id, at: X(o).created_at ?? "", kind: "new org", icon: "people", tint: "sage", title: o.name, by: o.category, more: o.tagline, open: () => router.push(`/org/${o.id}`), no: ["decline", () => api.modReviewOrg(o.id, false)], yes: ["approve", () => api.modReviewOrg(o.id, true)] })),
    ...(asks.data ?? []).map((a): Item => ({ key: "a" + a.id, at: a.at, kind: "wants their club's page", icon: "people", tint: "sage", title: a.club, by: [a.name, a.role].filter(Boolean).join(", "), more: a.proof, shot: a.proof_path, no: ["decline", () => adminClubAskNo(a.id)],
      // asked from the website: no account to give it to yet, so they're emailed a link from the clubs page
      yes: a.account ? ["approve", () => adminClubAskApprove(a.id)] : ["see it", async () => onTab("clubs")] })),
    ...(news.data?.requests ?? []).filter((r) => r.open).map((r): Item => ({ key: "n" + r.id, at: r.created_at, kind: `wants to post ${api.newsCatLabel(r.category)}`, icon: "megaphone", tint: "blue", title: r.name, more: r.why, no: ["decline", () => api.decideNews(r.id, false)], yes: ["approve", () => api.decideNews(r.id, true, r.category)] })),
    ...(ras.data ?? []).map((r): Item => ({ key: "ra" + r.id, at: r.created_at, kind: "says they're an RA", icon: "home", tint: "tan", title: r.user.full_name, by: r.hall, no: ["no", () => api.decideRA(r.id, false)], yes: ["see proof", async () => onTab("ras")] })),
    ...(draw.data ?? []).map((d): Item => ({ key: "d" + d.id, at: d.created_at, kind: "drawing to approve", icon: "edit", tint: "butter", title: d.name, by: d.where, open: () => onTab("drawing"), yes: ["look", async () => onTab("drawing")] })),
    ...(tips.data ?? []).map((t): Item => ({ key: "t" + t.id, at: t.created_at, kind: "tip", icon: "star", tint: "butter", title: t.body, by: t.by, pic: t.image_path, open: () => onTab("tips"), no: ["clear", () => api.tipClose(t.id)], yes: ["make it an event", async () => onTab("tips")] })),
    ...(ideas.data ?? []).map((s): Item => ({ key: "s" + s.id, at: s.created_at, kind: SAID[s.kind] ?? "note", icon: s.kind === "bug" ? "flag" : "star", tint: s.kind === "bug" || s.kind === "deal_ended" ? "pink" : "butter", title: s.body, by: s.by, more: s.context ? `on ${s.context.screen || "?"} · ${s.context.device}${(s.context.errors ?? []).length ? ` · error: ${s.context.errors![0]}` : ""}` : null, no: ["clear", () => api.closeCampusSuggestion(s.id, false)], yes: ["done", () => api.closeCampusSuggestion(s.id, true)] })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const loading = [reports, orgs, news, ras, draw, tips, ideas].some((q) => q.isLoading);
  const act = async (i: Item, [, fn]: [string, () => Promise<unknown>]) => { setBusy(i.key); try { await fn(); await Promise.all(["modQueue", "modOrgs", "modNews", "raRequests", "drawingsPending", "tips", "campusSuggestions", "clubAsks"].map((k) => qc.invalidateQueries({ queryKey: [k] }))); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  if (loading && !list.length) return <Loading />;
  if (!list.length) return <Empty title="all caught up" duck="plain" says="nobody needs you. go outside." />;
  return (
    <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      {list.map((i, n) => (
        <View key={i.key} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 8, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: n ? 1 : 0, borderTopColor: c.div, opacity: busy === i.key ? 0.45 : 1 }}>
          {i.pic ? <Image source={{ uri: publicUrl("media", i.pic)! }} style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" /> : <View style={{ width: 38, height: 38, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: c[i.tint] }}><Icon name={i.icon} size={17} color={c.ink} /></View>}
          <Pressable accessibilityRole="button" disabled={!i.open && !i.more && !i.shot} onPress={() => ((i.more || i.shot) && show !== i.key ? setShow(i.key) : i.open ? i.open() : setShow(null))} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 1 }}>
            <T size={15} weight="bold" asis lines={show === i.key ? undefined : 2}>{i.title}</T>
            <T size={12.5} color={c.muted2} asis lines={1}>{[i.kind, i.by, i.at ? ago(i.at) : ""].filter(Boolean).join(" · ")}</T>
            {i.shot && show !== i.key ? <T size={12.5} weight="bold" color={c.roseInk}>see their proof</T> : null}
            {show === i.key && i.shot ? <View style={{ paddingTop: 6 }}><ProofShot path={i.shot} /></View> : null}
            {show === i.key && i.more ? <T size={13.5} asis style={{ paddingTop: 4 }}>{i.more}</T> : null}
          </Pressable>
          <Row gap={6} style={{ marginLeft: "auto" }}>{i.no ? <Button small kind="outline" label={i.no[0]} disabled={!!busy} onPress={() => { void act(i, i.no!); }} /> : null}{i.yes ? <Button small kind={i.no ? "ink" : "soft"} label={i.yes[0]} disabled={!!busy} onPress={() => { void act(i, i.yes!); }} /> : null}</Row>
        </View>))}
    </View>);
}
