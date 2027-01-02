import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Card, Chip, Field, Row, SheetLoading, SheetScreen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { useTitle } from "@/lib/title";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

import { RoundSteps, appDay as day, appTime as time, dueLine } from "@/components/Rounds";

/** Applying to a club: the form, then where you are in their process, interview times, and what they decided. */
export default function Apply() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orgId = useQuery({ queryKey: ["cycleOrg", id], queryFn: () => api.cycleOrg(id), enabled: !!id });
  const org = useQuery({ queryKey: ["org", orgId.data], queryFn: () => api.org(orgId.data!), enabled: !!orgId.data });
  const q = useQuery({ queryKey: ["orgCycle", orgId.data], queryFn: () => api.orgCycle(orgId.data!), enabled: !!orgId.data });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  const cy = q.data;
  const mine = cy?.mine ?? null;
  useEffect(() => { if (mine) { setAnswers(mine.answers ?? {}); setRoles(mine.roles ?? []); } }, [mine?.id]);
  useTitle(org.data ? `apply to ${org.data.org.name}` : "apply");
  const stuck = orgId.isError || org.isError || q.isError, gone = (orgId.isFetched && !orgId.isError && !orgId.data) || (q.isFetched && !q.isError && !cy);
  if (stuck || gone) return <SheetScreen><View style={{ gap: 12, paddingBottom: 20 }}><T size={20} weight="display">{gone ? "this application is closed" : "that didn't load"}</T><T size={14.5} color={c.muted2}>{gone ? "follow the club to hear when the next one opens." : "check your connection and try again."}</T><Button label={gone && orgId.data ? "open the club" : gone ? "back" : "try again"} style={{ alignSelf: "flex-start" }} onPress={() => { if (!gone) { void orgId.refetch(); void org.refetch(); void q.refetch(); } else if (orgId.data) router.replace(`/org/${orgId.data}`); else if (router.canGoBack()) router.back(); else router.replace("/"); }} /></View></SheetScreen>;
  if (!cy || !org.data) return <SheetLoading />;
  const o = org.data.org;
  const refresh = () => { q.refetch(); qc.invalidateQueries({ queryKey: ["myApplications"] }); };
  const open = cy.state === "open";
  const showForm = open && (!mine || mine.status === "withdrawn" || (editing && mine.round === 0 && mine.status === "active"));
  const missing = cy.questions.filter((x) => x.required !== false && !(answers[x.id] ?? "").trim());
  const send = async () => {
    setBusy(true);
    try { await api.submitApplication(cy.id, answers, roles); setEditing(false); toast(mine && mine.status !== "withdrawn" ? "saved" : "sent · you'll hear back here"); refresh(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const withdraw = () => Alert.alert("withdraw your application?", "the officers won't see it anymore. you can apply again while it's open.", [
    { text: "cancel", style: "cancel" },
    { text: "withdraw", style: "destructive", onPress: async () => { try { await api.withdrawApplication(mine!.id); refresh(); } catch (e) { toast(friendlyError(e)); } } }]);
  const book = async (slotId: string) => { try { await api.bookInterview(mine!.id, slotId); toast("booked · you'll get a reminder the day before"); refresh(); } catch (e) { toast(friendlyError(e)); refresh(); } };
  const round = mine ? cy.rounds[mine.round] : null;
  const days = mine ? [...new Set(mine.slots.map((s) => day(s.starts_at)))] : [];

  return (
    <SheetScreen><View style={{ gap: 14, paddingBottom: 24 }}>
      <Pressable accessibilityRole="link" onPress={() => router.push(`/org/${o.id}`)}>
        <Row>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square />
          <View style={{ flex: 1 }}><T size={16} weight="black" asis>{o.name}</T><T size={13} color={c.muted2}>{dueLine(cy)}</T></View>
          <Icon name="chevron" size={14} color={c.muted} />
        </Row>
      </Pressable>
      <View style={{ gap: 6 }}>
        <T size={24} weight="display" asis>{cy.title}</T>
        {cy.about ? <T size={14.5} color={c.muted2} asis>{cy.about}</T> : null}
      </View>
      <RoundSteps rounds={cy.rounds} at={mine && mine.status !== "withdrawn" ? mine.round : -1} done={mine?.status === "accepted"} />

      {/* where you are */}
      {mine && mine.status !== "withdrawn" && !showForm ? (
        <Card style={{ gap: 10, backgroundColor: mine.status === "accepted" ? c.sage : mine.status === "declined" ? c.card : c.card }}>
          <T size={19} weight="display" color={mine.status === "accepted" ? c.sageInk : c.ink}>
            {mine.status === "accepted" ? "you're in" : mine.status === "declined" ? "not this time" : mine.round === 0 ? "sent" : `you're through to ${round?.title ?? "the next round"}`}
          </T>
          <T size={14} color={c.muted2} asis={!!mine.message}>
            {mine.message ?? (mine.status === "accepted" ? "you're a member now, and the club's chats are in social." : mine.status === "declined" ? "thanks for applying. they couldn't offer a spot this round." : mine.round === 0 ? `they're reading applications. you'll hear back here${cy.closes_at ? ` after ${day(cy.closes_at)}` : ""}.` : round?.kind === "interview" ? "pick a time below." : "they'll be in touch here.")}
          </T>
          {mine.status === "accepted" ? <Button label={`open ${o.name}`} asis onPress={() => router.push(`/org/${o.id}`)} /> : null}
          {mine.status === "active" && mine.round === 0 && open ? <Button small kind="soft" icon="edit" label="change my answers" onPress={() => setEditing(true)} /> : null}
        </Card>
      ) : null}

      {/* interview times */}
      {mine && mine.status === "active" && round?.kind === "interview" ? (
        <View style={{ gap: 10 }}>
          {mine.booking ? (
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 46, height: 46, borderRadius: rad.md, backgroundColor: c.pinkLight, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={20} color={c.pinkLightInk} /></View>
              <View style={{ flex: 1 }}>
                <T size={15.5} weight="black">{day(mine.booking.starts_at)} · {time(mine.booking.starts_at)}</T>
                <T size={13} color={c.muted2} asis>{[`${mine.booking.minutes} min`, mine.booking.place].filter(Boolean).join(" · ")}</T>
              </View>
            </Card>
          ) : null}
          <T size={13} weight="black" color={c.muted2}>{mine.booking ? "change your time" : "pick a time"}</T>
          {!mine.slots.length ? <T size={14} color={c.muted2}>no open times yet. you'll get a notification when they post some.</T> : days.map((d) => (
            <View key={d} style={{ gap: 6 }}>
              <T size={13.5} weight="bold">{d}</T>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                {mine.slots.filter((s) => day(s.starts_at) === d).map((s) => <Chip key={s.id} label={time(s.starts_at)} on={mine.booking?.slot_id === s.id} onPress={() => mine.booking?.slot_id === s.id ? undefined : book(s.id)} />)}
              </Row>
            </View>
          ))}
          {mine.slots[0]?.place ? <T size={12.5} color={c.muted2} asis>at {mine.slots[0].place}</T> : null}
        </View>
      ) : null}

      {/* the form */}
      {showForm ? (
        <View style={{ gap: 14 }}>
          {cy.roles.length ? (
            <View style={{ gap: 8 }}>
              <T size={15} weight="black">what are you applying for?</T>
              <T size={12.5} color={c.muted2}>pick as many as you like</T>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                {cy.roles.map((r) => <Chip key={r} asis label={r} on={roles.includes(r)} onPress={() => setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r])} />)}
              </Row>
            </View>
          ) : null}
          {cy.questions.map((x) => (
            <View key={x.id} style={{ gap: 8 }}>
              <T size={15} weight="black" asis>{x.q}{x.required === false ? <T size={12.5} color={c.muted2}>  optional</T> : null}</T>
              {x.kind === "choice" ? (
                <Row gap={6} style={{ flexWrap: "wrap" }}>
                  {(x.options ?? []).map((op) => <Chip key={op} asis label={op} on={answers[x.id] === op} onPress={() => setAnswers({ ...answers, [x.id]: op })} />)}
                </Row>
              ) : (
                <Field value={answers[x.id] ?? ""} onChangeText={(v) => setAnswers({ ...answers, [x.id]: v })} multiline={x.kind === "long"} maxLength={x.kind === "short" ? 200 : 2000}
                  style={x.kind === "long" ? { minHeight: 110, textAlignVertical: "top" } : undefined} placeholder={x.kind === "long" ? "a few sentences is plenty" : ""} />
              )}
            </View>
          ))}
          <Button label={mine && mine.status !== "withdrawn" ? "save my answers" : "send application"} loading={busy}
            disabled={!!missing.length || (cy.roles.length > 0 && !roles.length)} onPress={send} />
          {missing.length || (cy.roles.length > 0 && !roles.length) ? <T size={12.5} color={c.muted2} center>{cy.roles.length && !roles.length ? "pick what you're applying for" : `${missing.length} question${missing.length === 1 ? "" : "s"} left`}</T> : null}
          {editing ? <Button small kind="soft" label="cancel" onPress={() => { setEditing(false); setAnswers(mine!.answers); setRoles(mine!.roles); }} /> : null}
        </View>
      ) : !mine && !open ? <Card><T size={14.5} color={c.muted2}>{cy.state === "draft" ? "this isn't open yet." : "applications are closed. follow the club to hear when the next round opens."}</T></Card> : null}

      {/* questions go to the officers' inbox, not a dm: their reply comes back as a notification */}
      {ask === null ? <Button small kind="soft" icon="dm" label="ask the officers a question" onPress={() => setAsk("")} /> : (
        <Card style={{ gap: 8 }}>
          <T size={13} color={c.muted2}>goes to {o.name}'s officers · their reply comes back as a notification</T>
          <Field value={ask} onChangeText={setAsk} maxLength={600} multiline placeholder="about the interview, the time it takes, anything" />
          <Row gap={8}>
            <Button small kind="soft" label="cancel" style={{ flex: 1 }} onPress={() => setAsk(null)} />
            <Button small label="send" style={{ flex: 1 }} disabled={(ask ?? "").trim().length < 2} onPress={async () => { try { await api.writeToOrg(o.id, ask!); setAsk(null); toast("sent to the officers"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        </Card>
      )}
      {mine && mine.status === "active" && !showForm ? <Pressable onPress={withdraw} style={{ alignSelf: "center", padding: 10 }}><T size={13} weight="bold" color={c.muted2}>withdraw my application</T></Pressable> : null}
    </View></SheetScreen>
  );
}
