import { pol } from "@/lib/frost";
// Small org pieces: roles members pick for themselves, the "renew your membership" banner, and how an officer
// hears about the org's activity (now, a 6 pm summary, or everything).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

/** Roles anyone in the org can pick (some open their own chat). */
export function OrgRoles({ orgId, member }: { orgId: string; member: boolean }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["orgRoles", orgId], queryFn: () => api.orgRolesPickable(orgId), enabled: member });
  const roles = q.data ?? [];
  if (!member || !roles.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Row><T size={17} weight="display" style={{ flex: 1 }}>your roles</T><T size={12.5} color={c.muted2}>pick any</T></Row>
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {roles.map((r) => (
          <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: r.mine }} onPress={async () => { try { await api.orgRolePick(r.id, !r.mine); q.refetch(); if (!r.mine && r.chat) toast(`you're in the ${r.name} chat`); } catch (e) { toast(friendlyError(e)); } }}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, ...pol(c, r.mine ? c.ink : c.soft)}}>
            {r.mine ? <Icon name="check" size={12} color={c.bg} stroke={2.8} /> : null}
            <T size={13.5} weight="bold" color={r.mine ? c.bg : c.ink}>{r.name}</T>
            {r.chat ? <Icon name="chat" size={12} color={r.mine ? c.bg : c.muted2} /> : null}
          </Pressable>
        ))}
      </Row>
      {roles.some((r) => r.chat) ? <T size={12} color={c.muted2}>roles with a chat bubble open their own channel</T> : null}
    </View>
  );
}

/** For someone who went back to following when the year turned over. */
export function RenewBanner({ orgId, name }: { orgId: string; name: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["lapsed", orgId], queryFn: () => api.myLapsed(orgId) });
  if (!q.data) return null;
  return (
    <View style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.butter }}>
      <T size={15} weight="black" color={c.butterInk}>renew your membership</T>
      <T size={13.5} color={c.butterInk}>{name} asks members to renew each year. you're following until you do.</T>
      <Button label="renew" onPress={async () => { try { await api.renewMembership(orgId); qc.invalidateQueries({ queryKey: ["lapsed", orgId] }); qc.invalidateQueries({ queryKey: ["org", orgId] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); toast("you're back in"); } catch (e) { toast(friendlyError(e)); } }} />
    </View>
  );
}

const MODES: [api.NotifyMode, string, string][] = [
  ["now", "as it happens", "questions right away, the rest collapsed into one note (\"40 going\", \"x and 4 others commented\")"],
  ["daily", "a daily summary", "questions right away. everything else in one notification at 6 pm"],
  ["all", "every rsvp and upvote", "gets noisy fast. most officers leave this off"],
];
/** How this officer hears about the org's activity. Just for them; other officers pick their own. */
export function OrgNotifySheet({ orgId, mode, open, onClose, renew }: { orgId: string; mode: api.NotifyMode; open: boolean; onClose: () => void; renew: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const set = async (m: api.NotifyMode) => { try { await api.setOrgNotify(orgId, m); qc.invalidateQueries({ queryKey: ["org", orgId] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); toast("saved"); onClose(); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Sheet open={open} onClose={onClose} title="notify me about" sub="just for you · other officers set their own">
      <View style={{ gap: 8 }}>
        {MODES.map(([k, label, sub]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: mode === k }} onPress={() => set(k)} style={{ padding: 12, gap: 2, borderRadius: rad.md, borderWidth: 1.5, borderColor: mode === k ? c.ink : c.div, backgroundColor: mode === k ? c.card : "transparent" }}>
            <Row><T size={15} weight="black" style={{ flex: 1 }}>{label}</T>{mode === k ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}</Row>
            <T size={12.5} color={c.muted2}>{sub}</T>
          </Pressable>
        ))}
        <View style={{ height: 1, backgroundColor: c.div, marginVertical: 6 }} />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: renew }} onPress={async () => { try { await api.setOrgRenewal(orgId, !renew); qc.invalidateQueries({ queryKey: ["org", orgId] }); toast(!renew ? "members renew each september" : "membership doesn't expire"); } catch (e) { toast(friendlyError(e)); } }}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: renew ? c.ink : c.line, backgroundColor: renew ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{renew ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <View style={{ flex: 1 }}><T size={14.5} weight="bold">members renew every year</T><T size={12.5} color={c.muted2}>each september, members go back to following until they renew. officers stay. this is for the whole org</T></View>
        </Pressable>
      </View>
    </Sheet>
  );
}
