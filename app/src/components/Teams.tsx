// Teams inside an org: a named set of members with a lead and its own chat ("mechanical", "software", "outreach").
// TeamsCard is what officers (and a team's lead) use to make and change them. OrgChart is what everyone sees on the
// org's page: who runs it, by title, then each team with its lead.
import { found } from "@/lib/fold";
import { polished } from "@/lib/frost";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, Button, Card, Faces, Field, Row, Sheet, T, useToast } from "./ui";

type Person = { id: string; full_name: string; avatar_path: string | null };
type Member = { role: string; title: string | null; user: Person };

export function useTeams(orgId: string | undefined) { return useQuery({ queryKey: ["orgTeams", orgId], queryFn: () => api.orgTeams(orgId!), enabled: !!orgId }); }

function TeamSheet({ orgId, team, open, onClose, members, officer }: { orgId: string; team: api.OrgTeam | null; open: boolean; onClose: () => void; members: Member[]; officer: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [lead, setLead] = useState<string | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [self, setSelf] = useState(false);   // members can pick this team (a "role") for themselves
  useEffect(() => { if (open) { setSelf(!!(team as any)?.self_join); setName(team?.name ?? ""); setLead(team?.lead?.id ?? null); setIds(team?.members.map((m) => m.id) ?? []); setQ(""); } }, [open, team]);
  const done = () => { qc.invalidateQueries({ queryKey: ["orgTeams", orgId] }); qc.invalidateQueries({ queryKey: ["threads"] }); onClose(); };
  const save = async () => { setBusy(true); try { const tid = await api.orgTeamSave(orgId, team?.id ?? null, name, lead, ids); if (officer && self !== !!(team as any)?.self_join) await api.orgTeamSelf(tid ?? team!.id, self); toast(team ? "team saved" : `${name.trim()} is set up · it has its own chat`); done(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const remove = async () => { if (!team) return; setBusy(true); try { await api.orgTeamDelete(team.id); toast("team removed"); done(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const shown = members.filter((m) => found(m.user.full_name, q));
  return (
    <Sheet open={open} onClose={onClose} title={team ? team.name : "new team"} sub={team ? `${ids.length} on the team` : "a group inside the org with a lead and its own chat"}
      footer={<Button label={team ? "save" : "make the team"} loading={busy} disabled={name.trim().length < 2} onPress={save} />}>
      <View style={{ gap: 12 }}>
        {officer ? <Field label="team name" value={name} onChangeText={setName} maxLength={40} placeholder="e.g. mechanical, outreach, events" /> : null}
        {officer ? (
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: self }} onPress={() => setSelf(!self)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: self ? c.ink : c.grey2, backgroundColor: self ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{self ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">members can pick this themselves</T><T size={12.5} color={c.muted2}>it shows as a role on the org page; picking it adds them to its chat</T></View>
          </Pressable>
        ) : null}
        <View style={{ gap: 4 }}>
          <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>who's on it</T><T size={12} color={c.muted2}>{officer ? "tap the star to make someone the lead" : "you lead this team"}</T></Row>
          {members.length > 10 ? <Field value={q} onChangeText={setQ} placeholder="search members" autoCapitalize="none" /> : null}
          {shown.map((m) => {
            const on = ids.includes(m.user.id), isLead = lead === m.user.id;
            return (
              <Row key={m.user.id} gap={10} style={{ minHeight: 48 }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { if (on) { setIds(ids.filter((x) => x !== m.user.id)); if (isLead && officer) setLead(null); } else setIds([...ids, m.user.id]); }} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={11} color={c.bg} stroke={3.2} /> : null}</View>
                  <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={32} />
                  <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{m.user.full_name}</T>{m.title || m.role !== "member" ? <T size={12} color={c.muted2}>{m.title ?? m.role}</T> : null}</View>
                </Pressable>
                {officer ? (
                  <Pressable accessibilityLabel={`Make ${m.user.full_name} the lead`} accessibilityState={{ selected: isLead }} hitSlop={6} onPress={() => { setLead(isLead ? null : m.user.id); if (!on) setIds([...ids, m.user.id]); }}
                    style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: isLead ? c.butter : "transparent", borderWidth: 1.5, borderColor: isLead ? c.butter : c.edge }}>
                    <Icon name="star" size={12} color={isLead ? c.butterInk : c.muted2} /><T size={12} weight="bold" color={isLead ? c.butterInk : c.muted2}>lead</T>
                  </Pressable>
                ) : isLead ? <T size={12} weight="bold" color={c.butterInk}>lead</T> : null}
              </Row>
            );
          })}
        </View>
        {team && officer ? <Pressable onPress={remove} style={{ alignSelf: "center", paddingVertical: 6 }}><T size={13.5} weight="bold" color={c.roseInk}>remove this team and its chat</T></Pressable> : null}
      </View>
    </Sheet>
  );
}

/** On the manage page: the org's teams, with a way to add and change them. */
export function TeamsCard({ orgId, members, officer, meId }: { orgId: string; members: Member[]; officer: boolean; meId?: string }) {
  const c = useColors();
  const teams = useTeams(orgId);
  const [edit, setEdit] = useState<api.OrgTeam | null>(null);
  const [open, setOpen] = useState(false);
  const list = teams.data ?? [];
  return (
    <Card style={{ gap: 10 }}>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={15} weight="black">teams</T>
          <T size={13} color={c.muted2}>{list.length ? "each has a lead and its own chat" : "split the org into groups with a lead and a chat each: committees, project teams, sections"}</T>
        </View>
        {officer ? <Button small kind="soft" icon="plus" label="new team" onPress={() => { setEdit(null); setOpen(true); }} /> : null}
      </Row>
      {list.map((t) => {
        const can = officer || t.lead?.id === meId;
        return (
          <Pressable key={t.id} disabled={!can} onPress={() => { setEdit(t); setOpen(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} weight="bold" asis lines={1}>{t.name}</T>
              <T size={12.5} color={c.muted2} asis lines={1}>{t.lead ? `led by ${t.lead.full_name.split(" ")[0]} · ` : "no lead yet · "}{t.members.length} {t.members.length === 1 ? "person" : "people"}</T>
            </View>
            <Faces names={t.members.slice(0, 3).map((m) => m.full_name)} paths={t.members.slice(0, 3).map((m) => m.avatar_path)} size={22} />
            {can ? <Icon name="chevron" size={12} color={c.muted2} /> : null}
          </Pressable>
        );
      })}
      <TeamSheet orgId={orgId} team={edit} open={open} onClose={() => setOpen(false)} members={members} officer={officer} />
    </Card>
  );
}

/** On the org's page: who runs it, and its teams. Built from titles and teams, so a new member can see who does what. */
export function OrgChart({ orgId, members, meId, noLeaders }: { orgId: string; members: Member[]; meId?: string; /** the page has its own "meet the team": don't list them twice */ noLeaders?: boolean }) {
  const c = useColors();
  const teams = useTeams(orgId);
  const [team, setTeam] = useState<api.OrgTeam | null>(null);
  const [mineTeam, setMineTeam] = useState<api.OrgTeam | null>(null);   // a team i lead, open for changing
  const rank = (m: Member) => (m.role === "owner" ? 0 : m.role === "officer" ? 1 : 2);
  const leaders = noLeaders ? [] : members.filter((m) => m.user && (m.role !== "member" || m.title)).sort((a, b) => rank(a) - rank(b));
  const list = teams.data ?? [];
  if (!leaders.length && !list.length) return null;
  const person = (p: Person, line: string, onGo?: () => void) => (
    <Pressable key={p.id + line} onPress={() => { onGo?.(); router.push(`/u/${p.id}`); }} style={({ pressed }) => ({ width: "48.5%", flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
      <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
      <View style={{ flex: 1, minWidth: 0 }}><T size={13.5} weight="bold" asis lines={1}>{p.full_name.split(" ")[0]}</T><T size={12} color={c.muted2} lines={1}>{line}</T></View>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      {leaders.length ? (
        <>
          <T size={19} weight="display" style={{ marginTop: 10 }}>who runs it</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>{leaders.slice(0, 12).map((m) => person(m.user, m.title ?? m.role))}</View>
        </>
      ) : null}
      {list.length ? (
        <>
          <T size={19} weight="display" style={{ marginTop: leaders.length ? 14 : 10 }}>teams</T>
          {list.map((t) => (
            <Pressable key={t.id} onPress={() => setTeam(t)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14.5} weight="bold" asis lines={1}>{t.name}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{t.lead ? `led by ${t.lead.full_name}` : "no lead yet"} · {t.members.length} {t.members.length === 1 ? "person" : "people"}</T>
              </View>
              <Faces names={t.members.slice(0, 3).map((m) => m.full_name)} paths={t.members.slice(0, 3).map((m) => m.avatar_path)} size={22} />
              <Icon name="chevron" size={12} color={c.muted2} />
            </Pressable>
          ))}
        </>
      ) : null}
      <Sheet open={!!team} onClose={() => setTeam(null)} title={team?.name} sub={team?.lead ? `led by ${team.lead.full_name}` : undefined}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
          {(team?.members ?? []).map((p) => person(p, p.id === team?.lead?.id ? "lead" : "on the team", () => setTeam(null)))}
        </View>
        {team && team.lead?.id === meId ? <View style={{ marginTop: 12 }}><Button kind="soft" label="change who's on your team" onPress={() => { const t = team; setTeam(null); setMineTeam(t); }} /></View> : null}
      </Sheet>
      <TeamSheet orgId={orgId} team={mineTeam} open={!!mineTeam} onClose={() => setMineTeam(null)} members={members.filter((m) => m.user)} officer={false} />
    </View>
  );
}
