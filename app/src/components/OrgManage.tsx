import { polished, polishedInk, picked as pk } from "@/lib/frost";
import { RushDash } from "@/components/RushDash";
import { WelcomeNoteField } from "@/components/OrgWelcome";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { DashBox, DashHead, DashRow, SideCard, Two } from "@/components/DashRow";
import { BulkInviteSheet } from "@/components/BulkInvite";
import { TeamsCard } from "@/components/Teams";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { Alert, Platform, Pressable, Share, View } from "react-native";
import { ActionList, Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useQuery } from "@tanstack/react-query";
import { useFriends, useMe, useOrg, useOrgs, useOrgAttendance, useOrgDues, useOrgRequests } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

type Tab = "people" | "dues" | "attendance" | "rush";
type Shown = "overview" | Tab;
type Member = { role: "member" | "officer" | "owner"; title: string | null; user: { id: string; full_name: string; avatar_path: string | null } };

/** Officer tools for one org: requests and roles, dues, attendance, points. Drawn inside the club dashboard, one part at a time. */
export function OrgManage({ id, part: tab }: { id: string; part: Shown; onDues?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useOrg(id);
  const me = useMe();
  const friends = useFriends();
  const [inviteOpen, setInviteOpen] = useState(false), [pasteOpen, setPasteOpen] = useState(false);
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
  const inOrg = new Set(members.map((m) => m.user.id));
  const invitable = (friends.data ?? []).filter((f) => !inOrg.has(f.id) && !(requests.data ?? []).some((r) => r.user_id === f.id));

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

  return (
    <Screen title={o.name}>
      {tab === "overview" ? <WelcomeNoteField orgId={o.id} /> : null}

      {/* the rush chair's dashboard: who came to which rush nights, and where each person stands */}
      {tab === "rush" ? <RushDash org={o} titles={members.map((m) => (m).title ?? "").filter(Boolean)} /> : null}

      {tab === "people" ? (
        <><Two even main={<>
          {(requests.data ?? []).length ? <><DashHead>waiting</DashHead><DashBox>{(requests.data ?? []).map((q2, i) => (
            <DashRow key={q2.user_id} first={!i} title={q2.full_name} face={<Avatar name={q2.full_name} path={q2.avatar_path} size={30} />} more={[q2.note ? `"${q2.note}"` : q2.status === "invited" ? "invited" : "asked to join"]}
              right={q2.status === "requested" ? <Row gap={6}><Button small kind="soft" label="no" onPress={() => run(() => api.reviewRequest(id, q2.user_id, false))} /><Button small label="approve" onPress={() => run(() => api.reviewRequest(id, q2.user_id, true), `${q2.full_name.split(" ")[0]} is in`)} /></Row> : null} />))}</DashBox></> : null}
          <DashHead>bring people in</DashHead>
          <DashBox>
            <DashRow first icon="list" title="paste your email list" right={<Icon name="chevron" size={12} color={c.muted} />} onPress={() => setPasteOpen(true)} />
            <DashRow icon="addfriend" title="invite friends" right={<Icon name="chevron" size={12} color={c.muted} />} onPress={() => setInviteOpen(true)} />
            <DashRow icon="download" title="download the member list" onPress={() => {
              const csv = "name,role,title\n" + members.map((m) => [m.user.full_name, m.role, m.title ?? ""].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
              if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "members.csv"; document.body.appendChild(a); a.click(); a.remove(); toast("members.csv downloaded"); }
              else Share.share({ message: csv }).catch(() => {});
            }} />
          </DashBox>
          </>} side={<TeamsCard orgId={o.id} members={members} officer meId={me.data?.id} />} />
          <BulkInviteSheet org={{ id: o.id, name: o.name }} open={pasteOpen} onClose={() => setPasteOpen(false)} />
        </>
      ) : null}
      {tab === "overview" ? (
        <>
          {(o as any).student_group ? (
            <DashBox><DashRow first title={o.listed ? "anyone can find this group" : "invite only"} right={<Button small kind="soft" label={o.listed ? "make it invite only" : "let people find it"} onPress={() => run(() => api.setGroupListed(id, !o.listed), o.listed ? "invite-only now" : "listed")} />} /></DashBox>
          ) : (
            <>
            <DashBox>
              <Row gap={12} style={{ minHeight: 54, paddingHorizontal: 14 }}><T size={15} weight="bold" style={{ flex: 1 }}>who can join</T>
                <Segmented options={[["open", "anyone"], ["request", "you approve"], ["invite", "invite only"]]} value={o.join_policy} onChange={(k) => run(() => api.setOrgJoining(id, k, (o).join_question), k === "open" ? "anyone can join now" : k === "request" ? "you'll approve new members" : "invite only now")} /></Row>
              {o.join_policy === "request" ? (
                <Row gap={8} style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
                  <View style={{ flex: 1 }}><Field value={jq ?? (o).join_question ?? ""} onChangeText={setJq} maxLength={140} placeholder="a question for people asking to join" /></View>
                  {jq !== null && jq !== ((o).join_question ?? "") ? <Button small label="save" onPress={() => run(() => api.setOrgJoining(id, "request", jq), "saved").then((ok) => ok && setJq(null))} /> : null}
                </Row>
              ) : null}
            </DashBox>
            {(fam.data?.requests ?? []).length ? <DashBox>{fam.data!.requests.map((q2, i) => <DashRow key={q2.id} first={!i} title={q2.name} more={["wants to be one of your committees"]} right={<Row gap={6}><Button small kind="soft" label="no" onPress={() => run(() => api.decideParent(q2.id, id, false)).then(() => fam.refetch())} /><Button small label="approve" onPress={() => run(() => api.decideParent(q2.id, id, true), `${q2.name} is a committee now`).then(() => fam.refetch())} /></Row>} />)}</DashBox> : null}
            <DashBox>{fam.data?.parent ? <DashRow first title="part of" more={[fam.data.parent.name]} right={<Button small kind="soft" label="leave" onPress={() => run(() => api.leaveParent(id), "left").then(() => fam.refetch())} />} />
              : fam.data?.committees.length ? <DashRow first title="committees" more={[fam.data.committees.map((k) => k.name).join(", ")]} />
              : <DashRow first title="part of a bigger org?" right={<Button small kind="soft" label="ask to join it" onPress={() => { setFind(""); setParentOpen(true); }} />} />}</DashBox>
            </>
          )}
        </>
      ) : null}

      {tab === "dues" ? (
        <>
          <Two main={<>
          {/* people who say they've paid, or will in person: confirm as the money comes in */}
          {waitingPay.length ? (
            <><DashHead>did they pay?</DashHead><DashBox>{waitingPay.map((ch, i) => <DashRow key={ch.id} first={!i} title={ch.full_name} face={<Avatar name={ch.full_name} path={ch.avatar_path} id={ch.user_id} size={30} />} more={[`$${(ch.amount_cents / 100).toFixed(2)}${ch.seats === 2 ? " for 2" : ""} ${ch.method === "venmo" ? "venmo" : ch.method === "link" ? "online" : "cash"}`, ch.title]}
              right={<Row gap={6}><Button small kind="soft" label="no" onPress={() => run(() => api.paySettle(ch.id, false)).then(() => { charges.refetch(); dues.refetch(); })} /><Button small label="got it" onPress={() => run(() => api.paySettle(ch.id, true), `${ch.full_name.split(" ")[0]} is paid`).then(() => { charges.refetch(); dues.refetch(); })} /></Row>} />)}</DashBox></>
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
          <Row style={{ minHeight: 36 }}><View style={{ flex: 1 }}><DashHead>dues</DashHead></View><Button small kind="soft" icon="plus" label="new dues" onPress={() => { setText(""); setNum(""); setDuesOpen(true); }} /></Row>
          {!(dues.data ?? []).length ? <Empty quiet title="no dues yet" /> : null}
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
        </>} side={<>
          <DashBox><DashRow first title="ways to pay" more={[(o.pay_methods ?? []).length ? (o.pay_methods ?? []).map((m) => (m === "account" ? (pay.data?.acct_label ?? "student account") : m === "venmo" ? `venmo @${o.venmo_handle ?? ""}` : m === "link" ? (o.pay_link_label || "school site") : "cash")).join(", ") : "not set yet"]}
            right={<Button small kind="soft" label={(o.pay_methods ?? []).length ? "change" : "set up"} onPress={() => setPayOpen(true)} />} /></DashBox>
          {/* who hears about it when a member says they've paid. nobody picked: every officer does */}
          {members.filter((m) => m.role !== "member").length > 1 ? (
            <Card style={{ gap: 8 }}>
              <T size={15} weight="bold">who hears when somebody pays</T>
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
          </>} />
        </>
      ) : null}

      {tab === "attendance" ? (
        <>
          {attendance.isLoading ? <Loading /> : <Attended list={attendance.data ?? []} />}
        </>
      ) : null}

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

/** who came to what, and how that's going */
function Attended({ list }: { list: api.Attendance[] }) {
  const c = useColors(), had = list.filter((a) => a.checked_in > 0), came = had.reduce((n, a) => n + a.checked_in, 0), said = had.reduce((n, a) => n + a.going, 0), best = [...had].sort((a, b) => b.checked_in - a.checked_in)[0];
  if (!list.length) return <Empty quiet title="nobody has checked in to anything yet" sub="open check-in from an event's page on the day, and who came shows up here" />;
  const big = (n: string, l: string) => <View style={{ flex: 1, gap: 1 }}><T size={24} weight="display" asis>{n}</T><T size={13.5} color={c.muted2}>{l}</T></View>;
  return <Two first main={<DashBox>{list.map((a, i) => <View key={a.event_id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.div, paddingBottom: 12 }}><DashRow first title={a.title} more={[when(a.starts_at)]} right={<><T size={14.5} weight="bold">{a.checked_in}<T size={14.5} color={c.muted2}> of {a.going}</T></T><Icon name="chevron" size={12} color={c.muted} /></>} onPress={() => router.push(`/event/${a.event_id}`)} /><View style={{ height: 6, borderRadius: 3, marginHorizontal: 14, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${a.going ? Math.min(100, (a.checked_in / a.going) * 100) : 0}%`, height: 6, backgroundColor: c.denim }} /></View></View>)}</DashBox>}
    side={had.length ? <SideCard title="how people show up"><Row gap={12}>{big(said ? `${Math.min(100, Math.round((came / said) * 100))}%` : "-", "of who said going")}{big(String(Math.round(came / had.length)), "come on average")}</Row>{best ? <T size={14} color={c.muted2} asis>biggest: {best.title}, {best.checked_in} came</T> : null}</SideCard> : null} />;
}
