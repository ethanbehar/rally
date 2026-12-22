import { polished, polishedInk, picked as pk } from "@/lib/frost";
import { RushDash } from "@/components/RushDash";
import { WelcomeNoteField } from "@/components/OrgWelcome";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { BulkInviteCard } from "@/components/BulkInvite";
import { TeamsCard } from "@/components/Teams";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { Alert, Platform, Pressable, Share, View } from "react-native";
import { ActionList, Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useQuery } from "@tanstack/react-query";
import { useFriends, useMe, useOrg, useOrgs, useOrgAttendance, useOrgDues, useOrgPoints, useOrgRequests } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

type Tab = "people" | "dues" | "attendance" | "rush";
/** what the page is showing: the list of settings (Dec 22, laid out the way Discord's server settings are), or one of them */
type Shown = "hub" | "overview" | Tab;
type Member = { role: "member" | "officer" | "owner"; title: string | null; user: { id: string; full_name: string; avatar_path: string | null } };

/** Officer tools for one org: requests and roles, dues, attendance, points. */
export default function ManageOrg() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id, tab: tabIn, handoff: handoffParam } = useLocalSearchParams<{ id: string; tab?: string; handoff?: string }>();
  const q = useOrg(id);
  const me = useMe();
  const friends = useFriends();
  const [tab, setTab] = useState<Shown>(tabIn === "attendance" || tabIn === "dues" || tabIn === "rush" || tabIn === "people" || tabIn === "overview" ? tabIn : handoffParam === "1" ? "people" : "hub");
  const [picked, setPicked] = useState<Member | null>(null);
  const [titleOpen, setTitleOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [duesOpen, setDuesOpen] = useState(false);
  const [openDues, setOpenDues] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [num, setNum] = useState("");
  const members = (q.data?.members ?? []) as Member[];
  const mine = members.find((m) => m.user.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const requests = useOrgRequests(id, officer);
  const dues = useOrgDues(id);
  const attendance = useOrgAttendance(id, officer);
  const points = useOrgPoints(id);
  const fam = useQuery({ queryKey: ["orgFamily", id], queryFn: () => api.orgFamily(id), enabled: officer });
  const [parentOpen, setParentOpen] = useState(false);
  const [find, setFind] = useState("");
  const [jq, setJq] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const charges = useQuery({ queryKey: ["orgCharges", id], queryFn: () => api.orgCharges(id), enabled: !!id });
  const moneyOff = useQuery({ queryKey: ["moneyOfficers", id], queryFn: () => api.moneyOfficers(id), enabled: officer });
  const pay = useQuery({ queryKey: ["schoolPay"], queryFn: api.schoolPay, staleTime: 3600_000 });   // the join question being edited (null: as saved)
  const all = useOrgs();
  const running = useRef(false);   // one action at a time: a double tap on "create" or "got it" would do it twice
  if (!q.data || !me.data) return <Screen title="manage"><Loading /></Screen>;
  if (!officer) return <Screen title="manage"><Empty quiet title="officers only" sub="ask an officer to give you a role" /></Screen>;
  const o = q.data.org;
  const pts = new Map((points.data ?? []).map((p) => [p.user_id, p.points]));
  const inOrg = new Set(members.map((m) => m.user.id));
  const invitable = (friends.data ?? []).filter((f) => !inOrg.has(f.id) && !(requests.data ?? []).some((r) => r.user_id === f.id));

  // april and may, or straight from the reminder: an owner in their last year is asked who takes over
  const handoff = mine?.role === "owner" && (handoffParam === "1" || ((me.data)?.class_year === new Date().getFullYear() && [3, 4].includes(new Date().getMonth())));
  const waitingPay = (charges.data ?? []).filter((x) => x.status === "claimed" || x.status === "pending");
  const agreed = (charges.data ?? []).filter((x) => x.status === "agreed");
  const sent = (charges.data ?? []).some((x) => x.status === "submitted");
  // the sheet for the school's office: a csv with names, id numbers and amounts
  const sheet = async (fresh: boolean) => {
    try {
      const rows = await api.orgAccountSheet(id, fresh);
      if (!rows.length) { toast("nothing to download"); return; }
      const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
      const csv = [["name", pay.data?.sid_label ?? "id", "email", "amount", "for", "agreed on"].map(esc).join(","),
        ...rows.map((r) => [r.name, r.sid, r.email, (r.amount_cents / 100).toFixed(2), r.for ?? "", new Date(r.agreed_at).toLocaleDateString("en-US")].map(esc).join(","))].join("\n");
      const name = `${o.name.replace(/[^A-Za-z0-9]+/g, "-")}-${pay.data?.acct_label ?? "charges"}-${new Date().toISOString().slice(0, 10)}.csv`;
      if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast(`${name} downloaded`); }
      else await Share.share({ message: csv, title: name });
      charges.refetch();
    } catch (e) { toast(friendlyError(e)); }
  };

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    if (running.current) return false;
    running.current = true;
    try { await fn(); qc.invalidateQueries({ queryKey: ["org", id] }); if (ok) toast(ok); return true; } catch (e) { toast(friendlyError(e)); return false; } finally { running.current = false; }
  };

  const tools = (t: string) => () => router.push(`/org/tools/${o.id}?tab=${t}` as never);
  const waitingIn = (requests.data ?? []).length;
  const hub: [string, [string, IconName, () => void, (string | number)?][]][] = [
    ["settings", [
      ["overview", "tune", () => setTab("overview")],
      ["page", "globe", tools("page")],
      ["channels", "hash", tools("channels")],
      ["apps", "layers", () => router.push(`/org/apps/${o.id}` as never)],
    ]],
    ["people", [
      ["members", "people", () => setTab("people"), waitingIn || undefined],
      ...(o.kind === "greek" ? [["rush", "handshake", () => setTab("rush")] as [string, IconName, () => void]] : []),
      ["inbox", "mail", tools("inbox")],
      ["announce", "megaphone", tools("announce")],
    ]],
    ["money", [
      ["dues", "dollar", () => setTab("dues"), waitingPay.length || undefined],
    ]],
    ["activity", [
      ["dashboard", "poll", () => router.push(`/organize/${o.id}` as never)],
      ["attendance", "check", () => setTab("attendance")],
      ["insights", "chart", tools("insights")],
      ["club challenge", "flag", () => router.push(`/challenge/new?org=${o.id}` as never)],
      ["albums", "camera", () => router.push(`/org/albums/${o.id}` as never)],
      ["handoff binder", "book", () => router.push(`/org/notes/${o.id}` as never)],
    ]],
  ];
  return (
    <Screen title={tab === "hub" ? "settings" : o.name}>
      {tab === "hub" ? (
        <View style={{ gap: 18 }}>
          <View style={{ alignItems: "center", gap: 10, paddingTop: 4, paddingBottom: 2 }}>
            <Avatar name={o.name} path={o.logo_path} id={o.id} size={76} square bg={o.color} />
            <T size={19} weight="display" asis center>{o.name}</T>
          </View>
          {hub.map(([head, rows]) => (
            <View key={head} style={{ gap: 7 }}>
              <T size={13} weight="bold" color={c.muted2} style={{ paddingLeft: 4 }}>{head}</T>
              <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
                {rows.map(([label, icon, go, right], n) => (
                  <Pressable key={label} accessibilityRole="button" accessibilityLabel={right ? `${label}, ${right}` : label} onPress={go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", minHeight: 52, paddingLeft: 14, backgroundColor: pressed ? c.press : "transparent" })}>
                    <View style={{ width: 26, alignItems: "center" }}><Icon name={icon} size={19} color={c.ink} /></View>
                    <View style={{ flex: 1, minHeight: 52, marginLeft: 12, paddingRight: 14, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: n ? 1 : 0, borderTopColor: c.div }}>
                      <T size={16} weight="semi" asis lines={1} style={{ flex: 1 }}>{label}</T>
                      {right ? <View style={{ minWidth: 22, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: c.rose }}><T size={12} weight="black" color="#fff" asis style={{ lineHeight: 15 }}>{right}</T></View> : null}
                      <Icon name="chevron" size={13} color={c.muted} />
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Back to settings" hitSlop={8} onPress={() => setTab("hub")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 30, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="back" size={15} color={c.muted2} /><T size={13.5} weight="bold" color={c.muted2}>settings</T><T size={13.5} weight="bold" color={c.ink}>· {tab === "people" ? "members" : tab}</T>
        </Pressable>
      )}
      {tab === "overview" ? <WelcomeNoteField orgId={o.id} /> : null}

      {/* the rush chair's dashboard: who came to which rush nights, and where each person stands */}
      {tab === "rush" ? <RushDash org={o} titles={members.map((m) => (m).title ?? "").filter(Boolean)} /> : null}

      {tab === "people" ? (
        <>
          {/* the fastest way to fill a club: the email list officers already have */}
          <BulkInviteCard org={{ id: o.id, name: o.name }} compact={members.length > 8} />
          <TeamsCard orgId={o.id} members={members} officer meId={me.data?.id} />
          {/* the owner is graduating: pass it on before the logins leave with them */}
          {handoff ? (
            <Card style={{ gap: 8, borderColor: c.roseInk }}>
              <T size={15} weight="black">who runs {o.name} next year?</T>
              <T size={13} color={c.muted2}>you graduate this year. three things to pass on so the club keeps going:</T>
              <T size={13.5} asis>1. make the next president an officer, then tap them and choose "hand the org over to them"{"\n"}2. write what they need to know in the handoff binder{"\n"}3. check "ways to pay" and "who gets money alerts" on the dues tab</T>
              <Row gap={8}>
                <Button small kind="soft" label="handoff binder" style={{ flex: 1 }} onPress={() => router.push(`/org/notes/${o.id}`)} />
                <Button small kind="soft" label="dues setup" style={{ flex: 1 }} onPress={() => setTab("dues")} />
              </Row>
            </Card>
          ) : null}
          {(requests.data ?? []).length ? <T size={13} weight="black" color={c.muted2}>waiting</T> : null}
          {(requests.data ?? []).map((r) => (
            <Row key={r.user_id}>
              <Avatar name={r.full_name} path={r.avatar_path} size={38} />
              <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{r.full_name}</T><T size={12.5} color={c.muted2}>{r.status === "invited" ? "invited" : "asked to join"}</T>{r.note ? <T size={13.5} asis style={{ marginTop: 3 }}>"{r.note}"</T> : null}</View>
              {r.status === "requested" ? (
                <Row gap={6}>
                  <Button small kind="outline" label="decline" onPress={() => run(() => api.reviewRequest(id, r.user_id, false))} />
                  <Button small label="approve" onPress={() => run(() => api.reviewRequest(id, r.user_id, true), `${r.full_name.split(" ")[0]} is in`)} />
                </Row>
              ) : null}
            </Row>
          ))}
          <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{members.length} members</T><Button small kind="outline" label="export" onPress={() => {
            const csv = "name,role,title\n" + members.map((m) => [m.user.full_name, m.role, (m).title ?? ""].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
            if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "members.csv"; document.body.appendChild(a); a.click(); a.remove(); toast("members.csv downloaded"); }
            else Share.share({ message: csv }).catch(() => {});
          }} /><Button small kind="soft" icon="plus" label="invite" onPress={() => setInviteOpen(true)} /></Row>
          {members.map((m) => (
            <Pressable key={m.user.id} onPress={() => setPicked(m)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46 }}>
              <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={38} />
              <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{m.user.full_name}</T><T size={12.5} color={c.muted2}>{m.title ?? m.role}</T></View>
              {pts.get(m.user.id) ? <T size={13} weight="black" color={c.muted2}>{pts.get(m.user.id)} pts</T> : null}
            </Pressable>
          ))}
        </>
      ) : null}
      {tab === "overview" ? (
        <>
          {(o as any).student_group ? (
            <Card style={{ gap: 8, marginTop: 0 }}>
              <T size={15} weight="black">group</T>
              <T size={13} color={c.muted2}>{o.listed ? "anyone at your school can find this group and ask to join." : "invite-only. it doesn't show up in the orgs list."}</T>
              <Button small kind="outline" label={o.listed ? "make it invite-only" : "list it in the directory"} onPress={() => run(() => api.setGroupListed(id, !o.listed), o.listed ? "invite-only now" : "listed")} />
            </Card>
          ) : (
            <>
            <Card style={{ gap: 10, marginTop: 10 }}>
              <T size={15} weight="black">joining</T>
              <Segmented options={[["open", "anyone"], ["request", "you approve"], ["invite", "invite only"]]} value={o.join_policy} onChange={(k) => run(() => api.setOrgJoining(id, k, (o).join_question), k === "open" ? "anyone can join now" : k === "request" ? "you'll approve new members" : "invite only now")} />
              <T size={13} color={c.muted2}>{o.join_policy === "open" ? "anyone at your school can join in a tap. people who only want your events can follow instead." : o.join_policy === "request" ? "people ask to join and you approve them here. ask one question if you like, and their answer comes with the request." : "only people you invite can join. anyone can still get updates from your page."}</T>
              {o.join_policy === "request" ? (
                <Row gap={8}>
                  <View style={{ flex: 1 }}><Field value={jq ?? (o).join_question ?? ""} onChangeText={setJq} maxLength={140} placeholder="a question for people asking to join" /></View>
                  {jq !== null && jq !== ((o).join_question ?? "") ? <Button small label="save" onPress={() => run(() => api.setOrgJoining(id, "request", jq), "saved").then((ok) => ok && setJq(null))} /> : null}
                </Row>
              ) : null}
            </Card>
            <Card style={{ gap: 8, marginTop: 10 }}>
              <T size={15} weight="black">org family</T>
              {(fam.data?.requests ?? []).map((r) => (
                <Row key={r.id}>
                  <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{r.name}</T><T size={12.5} color={c.muted2}>wants to be a committee of {o.name}</T></View>
                  <Row gap={6}>
                    <Button small kind="outline" label="decline" onPress={() => run(() => api.decideParent(r.id, id, false)).then(() => fam.refetch())} />
                    <Button small label="approve" onPress={() => run(() => api.decideParent(r.id, id, true), `${r.name} is a committee now`).then(() => fam.refetch())} />
                  </Row>
                </Row>
              ))}
              {fam.data?.committees.length ? <T size={13} color={c.muted2}>committees: {fam.data.committees.map((k) => k.name).join(", ")}</T> : null}
              {fam.data?.parent ? (
                <>
                  <T size={13} color={c.muted2}>{o.name} is a committee of {fam.data.parent.name}. its officers can help run this page, and its followers see your events.</T>
                  <Button small kind="outline" label={`leave ${fam.data.parent.name}`} onPress={() => run(() => api.leaveParent(id), "left").then(() => fam.refetch())} />
                </>
              ) : !(fam.data?.committees.length) ? (
                <>
                  <T size={13} color={c.muted2}>part of a bigger org, like a committee of UPAC? ask to join it. their officers approve it.</T>
                  <Button small kind="soft" label="join a parent org" onPress={() => { setFind(""); setParentOpen(true); }} />
                </>
              ) : null}
            </Card>
            </>
          )}
        </>
      ) : null}

      {tab === "dues" ? (
        <>
          {/* how this club takes money: student account, venmo, cash */}
          <Card onPress={() => setPayOpen(true)}>
            <Row>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight="black">ways to pay</T>
                <T size={13} color={c.muted2} asis>{(o.pay_methods ?? []).length ? (o.pay_methods ?? []).map((m) => (m === "account" ? (pay.data?.acct_label ?? "student account") : m === "venmo" ? `venmo @${o.venmo_handle ?? ""}` : m === "link" ? (o.pay_link_label || "school site") : "cash")).join(" · ") : "not set yet · members can't pay from the app until you pick"}</T>
              </View>
              <T size={13} weight="bold" color={c.muted2}>{(o.pay_methods ?? []).length ? "change" : "set up"}</T>
            </Row>
          </Card>
          {/* who hears about it when a member says they've paid. nobody picked: every officer does */}
          {members.filter((m) => m.role !== "member").length > 1 ? (
            <Card style={{ gap: 8 }}>
              <View style={{ gap: 2 }}>
                <T size={15} weight="black">who gets money alerts</T>
                <T size={13} color={c.muted2}>{(moneyOff.data ?? []).length ? "only the officers you pick hear when someone says they've paid" : "every officer does right now. pick your treasurer to keep it to them"}</T>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {members.filter((m) => m.role !== "member").map((m) => {
                  const on = (moneyOff.data ?? []).includes(m.user.id);
                  return (
                    <Pressable key={m.user.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { const next = on ? (moneyOff.data ?? []).filter((x) => x !== m.user.id) : [...(moneyOff.data ?? []), m.user.id]; run(() => api.setMoneyOfficers(id, next)).then(() => moneyOff.refetch()); }}
                      style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingLeft: 5, paddingRight: 11, borderRadius: rad.sm, ...(on ? polishedInk(c) : polished(c)) }}>
                      <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={24} />
                      <T size={13} weight="bold" asis color={on ? c.bg : c.ink}>{m.user.full_name.split(" ")[0]}</T>
                      {on ? <Icon name="check" size={12} color={c.bg} stroke={2.8} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ) : null}
          {/* people who say they've paid, or will in person: confirm as the money comes in */}
          {waitingPay.length ? (
            <Card style={{ gap: 10 }}>
              <T size={15} weight="black">waiting on you · {waitingPay.length}</T>
              {waitingPay.map((ch) => (
                <Row key={ch.id}>
                  <Avatar name={ch.full_name} path={ch.avatar_path} id={ch.user_id} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={14.5} weight="bold" asis lines={1}>{ch.full_name}</T>
                    <T size={12.5} color={c.muted2} asis lines={1}>${(ch.amount_cents / 100).toFixed(2)}{ch.seats === 2 ? " for 2" : ""} · {ch.title} · {ch.method === "venmo" ? "venmo" : ch.method === "link" ? "paid online" : "cash"}</T>
                  </View>
                  <Row gap={6}>
                    <Button small kind="outline" label="no" onPress={() => run(() => api.paySettle(ch.id, false)).then(() => { charges.refetch(); dues.refetch(); })} />
                    <Button small label="got it" onPress={() => run(() => api.paySettle(ch.id, true), `${ch.full_name.split(" ")[0]} is paid`).then(() => { charges.refetch(); dues.refetch(); })} />
                  </Row>
                </Row>
              ))}
            </Card>
          ) : null}
          {/* everyone who agreed to be charged through the school: one sheet to send in */}
          {(o.pay_methods ?? []).includes("account") ? (
            <Card style={{ gap: 8 }}>
              <T size={15} weight="black" asis>{pay.data?.acct_label ?? "student account"} sheet</T>
              <T size={13} color={c.muted2} asis>{agreed.length ? `${agreed.length} ${agreed.length === 1 ? "person has" : "people have"} agreed to be charged ($${(agreed.reduce((a, b) => a + b.amount_cents, 0) / 100).toFixed(2)}). download the sheet with their ${pay.data?.sid_label ?? "id"}s and send it to the ${pay.data?.acct_label ?? "school"}'s office.` : "nobody new since the last sheet."}</T>
              <Button small label={agreed.length ? `download the sheet · ${agreed.length}` : "nothing new to download"} disabled={!agreed.length} onPress={() => sheet(true)} />
              {sent ? <Pressable onPress={() => sheet(false)} style={{ alignSelf: "center", paddingVertical: 4 }}><T size={13} weight="bold" color={c.muted2}>download the last sheet again</T></Pressable> : null}
            </Card>
          ) : null}
          <Button kind="soft" icon="plus" label="new dues" onPress={() => { setText(""); setNum(""); setDuesOpen(true); }} />
          {!(dues.data ?? []).length ? <Empty quiet title="no dues yet" sub="track who has paid · collect however your org does today" /> : null}
          {(dues.data ?? []).map((d) => {
            const paid = new Set(d.payments.map((p) => p.user_id));
            return (
              <Card key={d.id} onPress={() => setOpenDues(openDues === d.id ? null : d.id)}>
                <Row><T size={15} weight="black" asis style={{ flex: 1 }}>{d.title}</T><T size={15} weight="black" color={c.money}>${(d.amount_cents / 100).toFixed(2)}</T></Row>
                <Row>
                  <T size={12.5} color={c.muted2} style={{ flex: 1 }}>{paid.size} of {members.length} paid{d.due_at ? ` · due ${new Date(d.due_at).toLocaleDateString("en", { month: "short", day: "numeric" })}` : ""}</T>
                  {paid.size < members.length ? <Button small kind="soft" icon="bell" label="remind" onPress={async () => { try { const n = await api.duesRemind(d.id); toast(n ? `reminded ${n} ${n === 1 ? "person" : "people"} who still owe` : "everyone has paid or is paying"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
                </Row>
                {openDues === d.id ? members.map((m) => (
                  <Row key={m.user.id}>
                    <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={30} />
                    <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" asis lines={1}>{m.user.full_name}</T>{(() => { const ch = (charges.data ?? []).find((x) => x.dues_id === d.id && x.user_id === m.user.id); return ch ? <T size={11.5} color={c.muted2} asis>{ch.method === "account" ? (pay.data?.acct_label ?? "student account") + (ch.status === "submitted" ? " · on a sheet" : " · agreed") : ch.method === "venmo" ? (ch.status === "paid" ? "venmo" : "venmo · unconfirmed") : ch.method === "link" ? (ch.status === "paid" ? "online" : "online · unconfirmed") : ch.status === "paid" ? "cash" : "cash · not yet"}</T> : null; })()}</View>
                    <Button small kind={paid.has(m.user.id) ? "soft" : "outline"} icon={paid.has(m.user.id) ? "check" : undefined} label={paid.has(m.user.id) ? "paid" : "mark paid"} onPress={() => run(() => api.markDues(d.id, m.user.id, !paid.has(m.user.id)))} />
                  </Row>
                )) : null}
              </Card>
            );
          })}
        </>
      ) : null}

      {tab === "attendance" ? (
        <>
          {!(attendance.data ?? []).length ? <Empty quiet title="no events yet" sub="open check-in from an event's page to take attendance" /> : null}
          {(attendance.data ?? []).map((a) => (
            <Card key={a.event_id} onPress={() => router.push(`/event/${a.event_id}`)}>
              <T size={15} weight="black" asis>{a.title}</T>
              <T size={12.5} color={c.muted2} asis>{when(a.starts_at)} · {a.going} going · {a.checked_in} checked in</T>
            </Card>
          ))}
        </>
      ) : null}

      <Sheet open={!!picked && !titleOpen && !pointsOpen} onClose={() => setPicked(null)} title={picked?.user.full_name} sub={picked?.title ?? picked?.role}>
        <ActionList items={[
          { label: "view profile", onPress: () => { const u = picked!.user.id; setPicked(null); router.push(`/u/${u}`); } },
          { label: "set title", onPress: () => { setText(picked?.title ?? ""); setTitleOpen(true); } },
          { label: "give points", icon: "star", onPress: () => { setText(""); setNum(""); setPointsOpen(true); } },
          ...(picked?.role === "member"
            ? [{ label: "make officer", onPress: () => run(() => api.setMember(id, picked!.user.id, "officer"), "officer added").then(() => setPicked(null)) }]
            : picked?.role === "officer" ? [...(mine?.role === "owner" ? [{ label: "hand the org over to them", onPress: () => Alert.alert(`make ${picked!.user.full_name} the owner?`, "you'll stay on as an officer", [{ text: "cancel", style: "cancel" as const }, { text: "hand over", onPress: () => run(() => api.handOverOrg(id, picked!.user.id), "handed over · you're an officer now").then(() => setPicked(null)) }]) }] : []), { label: "back to member", onPress: () => run(() => api.setMember(id, picked!.user.id, "member")).then(() => setPicked(null)) }] : []),
          ...(picked && picked.role !== "owner" && picked.user.id !== me.data.id
            ? [{ label: "remove from org", danger: true, onPress: () => Alert.alert(`remove ${picked.user.full_name}?`, undefined, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: () => run(() => api.removeMember(id, picked.user.id)).then(() => setPicked(null)) }]) }]
            : []),
        ]} />
        <T size={12} color={c.muted2}>officers need the verified check</T>
      </Sheet>
      <Sheet open={titleOpen} onClose={() => setTitleOpen(false)} title="title" sub={picked?.user.full_name}>
        <Field value={text} onChangeText={setText} placeholder="e.g. treasurer" maxLength={30} />
        {/* a label, nothing more: it shows next to their name and on the org's page */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {["president", "vice president", "treasurer", "secretary", "social chair", "project lead", "team lead", "committee member"].map((t) => (
            <Pressable key={t} onPress={() => setText(t)} style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...pk(c, text === t), justifyContent: "center" }}><T size={12.5} weight="bold" color={text === t ? c.bg : c.ink}>{t}</T></Pressable>
          ))}
        </View>
        <Button label={text.trim() ? "save" : "save with no title"} onPress={() => run(() => api.setMemberTitle(id, picked!.user.id, text.trim() || null)).then((ok) => { if (ok) { setTitleOpen(false); setPicked(null); } })} />
      </Sheet>
      <Sheet open={pointsOpen} onClose={() => setPointsOpen(false)} title="give points" sub={picked?.user.full_name}>
        <Field value={num} onChangeText={(v) => setNum(v.replace(/[^0-9-]/g, "").slice(0, 4))} keyboardType="numbers-and-punctuation" placeholder="points (use - to take away)" />
        <Field value={text} onChangeText={setText} placeholder="what for" maxLength={80} />
        <Button label="save" disabled={!Number(num) || !text.trim()} onPress={() => run(() => api.givePoints(id, picked!.user.id, Number(num), text.trim()), "points saved").then((ok) => { if (ok) { setPointsOpen(false); setPicked(null); } })} />
      </Sheet>
      <Sheet open={parentOpen} onClose={() => setParentOpen(false)} title="join a parent org" sub={`${o.name} becomes one of its committees`}>
        <Field value={find} onChangeText={setFind} placeholder="search orgs" autoFocus />
        {(all.data ?? []).filter((x) => x.id !== id && !(x as any).student_group && !(x as any).parent_id && find.trim().length > 1 && x.name.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 8).map((x) => (
          <Pressable key={x.id} onPress={() => run(() => api.requestParent(id, x.id), `asked ${x.name}`).then((ok) => { if (ok) setParentOpen(false); })} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={x.name} path={x.logo_path} id={x.id} size={32} square bg={x.color} /><T size={15} weight="bold" asis style={{ flex: 1 }} lines={1}>{x.name}</T><T size={13} weight="black" color={c.blueInk}>ask</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet open={inviteOpen} onClose={() => setInviteOpen(false)} title="invite friends" sub={o.name}>
        {invitable.length ? invitable.map((f) => (
          <Pressable key={f.id} onPress={() => run(async () => { await api.inviteMember(id, f.id); requests.refetch(); }, `invite sent to ${f.full_name.split(" ")[0]}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={34} /><T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T><T size={13} weight="black" color={c.blueInk}>invite</T>
          </Pressable>
        )) : <T size={14} color={c.muted2}>no friends left to invite · share the org's page instead</T>}
      </Sheet>
      <Sheet open={duesOpen} onClose={() => setDuesOpen(false)} title="new dues">
        <Field value={text} onChangeText={setText} placeholder="e.g. fall dues" maxLength={60} />
        <Field value={num} onChangeText={(v) => setNum(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="amount in dollars" />
        <Button label="create" disabled={text.trim().length < 2 || !(Number(num) > 0)} onPress={() => run(() => api.createDues(id, text.trim(), Math.round(Number(num) * 100)), "dues created").then((ok) => ok && setDuesOpen(false))} />
      </Sheet>
      <MoneySetup org={{ id: o.id, name: o.name, pay_methods: o.pay_methods, venmo_handle: o.venmo_handle, pay_link: o.pay_link, pay_link_label: o.pay_link_label }} open={payOpen} start={["dues"]} onClose={() => setPayOpen(false)} onDone={() => { setPayOpen(false); qc.invalidateQueries({ queryKey: ["org", id] }); }} />
    </Screen>
  );
}
