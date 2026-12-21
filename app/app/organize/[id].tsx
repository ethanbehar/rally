import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, T, withSide, OfficialTag, SideFrame } from "@/components/ui";
import { useMe, useOrg, useOrgAttendance, useOrgDues, useOrgPoints, useOrgRequests } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { useColors, rad } from "@/lib/theme";

/** The organizer dashboard: one wide page for running an org from a laptop. Everything here is also
 *  in the phone's manage screen; this lays it side by side. */
export default withSide(Organize);
function Organize() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const me = useMe();
  const members = ((q.data?.members ?? []) as any[]);
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const requests = useOrgRequests(id, officer);
  const dues = useOrgDues(id);
  const attendance = useOrgAttendance(id, officer);
  const points = useOrgPoints(id);
  const elections = useQuery({ queryKey: ["org", id, "elections"], queryFn: () => api.elections(id), enabled: officer });
  const cycle = useQuery({ queryKey: ["orgCycle", id], queryFn: () => api.orgCycle(id), enabled: !!id });
  const rush = useQuery({ queryKey: ["org", id, "rush"], queryFn: () => api.rushList(id), enabled: officer });
  if (!q.data || !me.data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  if (!officer) return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: "center" }}><Empty quiet title="officers only" sub="ask an officer to give you a role" /></View>;
  const o = q.data.org;
  const cols = width >= 1080 ? 3 : width >= 720 ? 2 : 1;
  const waiting = (requests.data ?? []).filter((r) => r.status === "requested");
  const pts = new Map((points.data ?? []).map((p) => [p.user_id, p.points]));
  const upcoming = q.data.events;
  const past = (attendance.data ?? []).filter((a) => new Date(a.starts_at) < new Date()).slice(0, 6);
  const openDues = (dues.data ?? [])[0];
  const stat = (n: number | string, label: string) => (
    <View style={{ flex: 1, minWidth: 120, padding: 16, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <T size={30} weight="display">{n}</T><T size={13} weight="bold" color={c.muted2}>{label}</T>
    </View>
  );
  const panel = (title: string, icon: IconName, action: [string, string] | null, body: React.ReactNode) => (
    <View style={{ width: cols === 1 ? "100%" : cols === 2 ? "49%" : "32.4%", flexGrow: 1, padding: 16, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
      <Row><Icon name={icon} size={18} color={c.muted2} /><T size={16} weight="black" style={{ flex: 1 }}>{title}</T>{action ? <T size={13} weight="black" color={c.blueInk} onPress={() => router.push(action[1] as never)}>{action[0]}</T> : null}</Row>
      {body}
    </View>
  );
  const none = (t: string) => <T size={14} color={c.muted2}>{t}</T>;

  return (
    <SideFrame>
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: 20, gap: 16, alignItems: "center", paddingBottom: 80 }}>
      <View style={{ width: "100%", maxWidth: 1240, gap: 16 }}>
        <Row>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/org/${id}`))} style={{ width: 40, height: 40, borderRadius: 20, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="back" size={18} color={c.ink} /></Pressable>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={48} square bg={o.color} />
          <View style={{ flex: 1 }}><Row gap={6}><T size={26} weight="display" asis>{o.name}</T>{o.kind === "official" ? <OfficialTag /> : null}</Row><T size={13} color={c.muted2}>organizer dashboard{o.status === "pending" ? " · in review" : ""}</T></View>
          <Button small icon="plus" label="new event" onPress={() => router.push("/compose?kind=event")} />
        </Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {stat(members.length, "members")}
          {stat(waiting.length, "waiting to join")}
          {stat(upcoming.length, "events coming up")}
          {stat(past.reduce((a, b) => a + b.checked_in, 0), "check-ins, last 6 events")}
          {openDues ? stat(`${openDues.payments.length}/${members.length}`, `paid · ${openDues.title}`) : null}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}>
          {panel("waiting to join", "people", ["manage", `/org/manage/${id}`], waiting.length ? waiting.map((r) => (
            <Row key={r.user_id}>
              <Avatar name={r.full_name} path={r.avatar_path} size={34} /><View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{r.full_name}</T>{r.note ? <T size={13} asis color={c.muted2} lines={2}>"{r.note}"</T> : null}</View>
              <Button small kind="outline" label="decline" onPress={async () => { await api.reviewRequest(id, r.user_id, false).catch(() => {}); requests.refetch(); }} />
              <Button small label="approve" onPress={async () => { await api.reviewRequest(id, r.user_id, true).catch(() => {}); requests.refetch(); q.refetch(); }} />
            </Row>
          )) : none("nobody waiting"))}
          {panel("coming up", "cal", null, upcoming.length ? upcoming.map((e) => (
            <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)}><Row><View style={{ flex: 1 }}><T size={14.5} weight="black" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T></View><Icon name="chevron" size={13} color={c.muted} /></Row></Pressable>
          )) : none("nothing scheduled"))}
          {panel("attendance", "check", ["all", `/org/manage/${id}`], past.length ? past.map((a) => (
            <Pressable key={a.event_id} onPress={() => router.push(`/event/${a.event_id}`)}>
              <Row><T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>{a.title}</T><T size={13} weight="black" color={c.muted2}>{a.checked_in} in · {a.going} going</T></Row>
              <View style={{ height: 6, borderRadius: 3, ...pol(c, c.soft), marginTop: 4, overflow: "hidden" }}><View style={{ height: 6, width: `${a.going ? Math.min(100, (a.checked_in / a.going) * 100) : a.checked_in ? 100 : 0}%`, backgroundColor: c.money }} /></View>
            </Pressable>
          )) : none("open check-in at an event to take attendance"))}
          {panel("members", "social", ["manage", `/org/manage/${id}`], members.slice(0, 12).map((m) => (
            <Pressable key={m.user.id} onPress={() => router.push(`/u/${m.user.id}`)}><Row><Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={30} /><T size={14} weight="bold" asis style={{ flex: 1 }} lines={1}>{m.user.full_name}</T><T size={12.5} color={c.muted2}>{m.title ?? (m.role === "member" ? "" : m.role)}{pts.get(m.user.id) ? ` · ${pts.get(m.user.id)} pts` : ""}</T></Row></Pressable>
          )))}
          {panel("dues", "dollar", ["manage", `/org/manage/${id}`], (dues.data ?? []).length ? (dues.data ?? []).slice(0, 4).map((d) => (
            <View key={d.id}><Row><T size={14.5} weight="black" asis style={{ flex: 1 }}>{d.title}</T><T size={14} weight="black" color={c.money}>${(d.amount_cents / 100).toFixed(2)}</T></Row>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, marginTop: 4, overflow: "hidden" }}><View style={{ height: 6, width: `${members.length ? (d.payments.length / members.length) * 100 : 0}%`, backgroundColor: c.money }} /></View>
              <T size={12} color={c.muted2}>{d.payments.length} of {members.length} paid</T></View>
          )) : none("no dues set up"))}
          {panel("applications", "idcard", [cycle.data ? "open" : "start", `/org/apps/${id}`], cycle.data ? (
            <Row><T size={14.5} weight="black" asis style={{ flex: 1 }} lines={1}>{cycle.data.title}</T><T size={12.5} weight="bold" color={cycle.data.state === "open" ? c.roseInk : c.muted2}>{cycle.data.applicants ?? 0} applied</T></Row>
          ) : none("for clubs you apply to: a form, interviews, and everyone hears back at once"))}
          {panel("elections", "poll", ["open", `/org/elections/${id}`], (elections.data ?? []).length ? (elections.data ?? []).slice(0, 4).map((e) => (
            <Row key={e.id}><T size={14.5} weight="black" asis style={{ flex: 1 }}>{e.position}</T><T size={12.5} weight="bold" color={e.open ? c.roseInk : c.muted2}>{e.open ? `open · ${e.turnout} voted` : "closed"}</T></Row>
          )) : none("no elections"))}
          {o.kind === "greek" ? panel("rush", "star", ["manage", `/org/manage/${id}`], (rush.data ?? []).length ? (
            <>{(["interested", "invited", "bid", "accepted"] as const).map((st) => <Row key={st}><T size={14.5} weight="bold" style={{ flex: 1 }}>{st === "bid" ? "bids out" : st}</T><T size={16} weight="display">{(rush.data ?? []).filter((r) => r.status === st).length}</T></Row>)}</>
          ) : none("nobody has signed up yet")) : null}
          {panel("notes", "box", ["open", `/org/notes/${id}`], none("meeting notes for members and the officers' handoff binder"))}
        </View>
      </View>
    </ScrollView>
    </SideFrame>
  );
}
