import { pol, polished, polishedInk } from "@/lib/frost";
// What you study, as a list: a double or triple major is several majors on one program; a bachelor's then a master's
// (or a degree at another school before this one) is several programs. The first program you're in now is what the
// rest of the app calls your major.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/hooks/data";
import { gradAnswer } from "./GradLine";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { PickButton } from "./PickButton";
import { MAJORS, SuggestField } from "./Suggest";
import { Button, Field, Row, T, useToast } from "./ui";

const same = (a: api.Program[], b: api.Program[]) => JSON.stringify(a.map(strip)) === JSON.stringify(b.map(strip));
const strip = (p: api.Program) => [p.school_name.trim(), p.level, p.majors, p.grad_year, p.grad_month, p.current];

export function ProgramsEditor({ schoolName, major, year, month, grad, onSaved, after }: { /** what happens when it ends, under the one you're in now */ after?: React.ReactNode; schoolName: string; major?: string | null; year?: number | null; month?: number | null; grad?: boolean; onSaved: (lead: string | null) => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["programs", "me"], queryFn: () => api.programs() });
  const [rows, setRows] = useState<api.Program[] | null>(null);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [, setBusy] = useState(false), me = useMe();
  const fresh = (): api.Program => ({ school_name: schoolName, level: "bachelors", majors: [], grad_year: year ?? null, grad_month: 5, current: true });
  // nothing saved yet: start from the major and year already on the profile
  const saved: api.Program[] = q.data?.length ? q.data : [{ ...fresh(), level: grad ? "masters" : "bachelors", majors: major ? [major] : [], grad_month: month === 12 ? 12 : 5 }];
  useEffect(() => { if (q.data && rows === null) setRows(saved.map((r) => ({ ...r, majors: [...r.majors] }))); }, [q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  // it saves itself a moment after you stop
  const putRef = useRef<(l: api.Program[]) => void>(() => {});
  useEffect(() => { if (!rows || same(rows, saved)) return; const t = setTimeout(() => putRef.current(rows), 600); return () => clearTimeout(t); }, [rows]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return null;
  const set = (i: number, patch: Partial<api.Program>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const addMajor = (i: number, raw?: string) => {
    const v = (raw ?? draft[i] ?? "").trim().slice(0, 60);
    if (!v || rows[i].majors.length >= 3 || rows[i].majors.some((m) => m.toLowerCase() === v.toLowerCase())) return;
    set(i, { majors: [...rows[i].majors, v] }); setDraft({ ...draft, [i]: "" });
  };
  const put = async (list: api.Program[]) => {
    if (list.some((r) => r.school_name.trim().length < 2)) return;
    setBusy(true);
    try {
      await api.setPrograms(list);
      const lead = list.find((r) => r.current && r.majors.length);
      qc.setQueryData(["programs", "me"], list); qc.invalidateQueries({ queryKey: ["programs"], refetchType: "none" });
      // the semester your degree here ends is your class year too: one answer, not two
      const now = list.find((r) => r.current && r.school_name.trim().toLowerCase() === schoolName.toLowerCase());
      if (now?.grad_year && (now.grad_year !== year || now.grad_month !== (month === 12 ? 12 : 5)) && me.data && (me.data as { role?: string }).role !== "alum") await api.setGraduation(gradAnswer(me.data as never, now.grad_year, now.grad_month));
      onSaved(lead ? lead.majors.join(" + ").slice(0, 60) : null);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  putRef.current = (l) => { void put(l); };
  const yr = new Date().getFullYear();
  const terms = (r: api.Program) => { const a = Math.min(yr - 6, r.grad_year ?? yr), z = Math.max(yr + 7, r.grad_year ?? yr), out: [string, string][] = []; for (let y = z; y >= a; y--) out.push([`${y}-12`, `dec '${String(y).slice(2)}`], [`${y}-5`, `may '${String(y).slice(2)}`]); return out; };
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r, i) => {
        const here = r.school_name.trim().toLowerCase() === schoolName.toLowerCase();
        return (
          <View key={i} style={{ gap: 10, ...(i ? { borderTopWidth: 1, borderTopColor: c.div, paddingTop: 14, marginTop: 4 } : null) }}>
            {/* what it is, when it ends. whether you're in it now follows from that */}
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              <PickButton label="degree" options={api.LEVELS} value={r.level} onChange={(k) => set(i, { level: k })} />
              <T size={14} color={c.muted2}>{r.current ? "until" : "finished"}</T>
              <PickButton label="finishes" options={terms(r)} value={r.grad_year ? `${r.grad_year}-${r.grad_month}` : ""} onChange={(k) => { const [y, m] = k.split("-").map(Number); set(i, { grad_year: y, grad_month: m === 12 ? 12 : 5, current: new Date(y, m, 1).getTime() > Date.now() }); }} />
              <View style={{ flex: 1 }} />
              {rows.length > 1 ? <Pressable accessibilityLabel="Remove this program" hitSlop={8} onPress={() => setRows(rows.filter((_, k) => k !== i))} style={{ height: 34, justifyContent: "center" }}><T size={12.5} weight="bold" color={c.muted2}>remove</T></Pressable> : null}
            </Row>
            {/* majors: up to three on one program */}
            {r.majors.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {r.majors.map((m) => (
                  <Pressable key={m} accessibilityLabel={`Remove ${m}`} onPress={() => set(i, { majors: r.majors.filter((x) => x !== m) })} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingLeft: 11, paddingRight: 8, borderRadius: rad.sm, ...pol(c, c.soft)}}>
                    <T size={13.5} weight="bold" asis>{m}</T><Icon name="close" size={11} color={c.muted2} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            {r.majors.length < 3 ? (
              <Row gap={8} style={{ alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}><SuggestField label="" value={draft[i] ?? ""} onChange={(v) => { if (MAJORS.includes(v)) addMajor(i, v); else setDraft({ ...draft, [i]: v.slice(0, 60) }); }} options={MAJORS.filter((m) => !r.majors.includes(m))} placeholder={r.majors.length ? "add another major" : "start typing · e.g. business analytics"} /></View>
                {(draft[i] ?? "").trim() ? <Pressable accessibilityLabel="Add this major" onPress={() => addMajor(i)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, ...pol(c, c.soft), justifyContent: "center" }}><T size={13.5} weight="bold">add</T></Pressable> : null}
              </Row>
            ) : null}
            {/* where: here unless you say otherwise (a degree you did, or are doing, somewhere else) */}
            {here ? (
              <Row gap={8}>
                <Icon name="cap" size={14} color={c.muted2} /><T size={13.5} asis style={{ flex: 1 }} lines={1}>{schoolName}</T>
                <Pressable hitSlop={8} onPress={() => set(i, { school_name: "" })}><T size={12.5} weight="bold" color={c.muted2}>another school</T></Pressable>
              </Row>
            ) : (
              <View style={{ gap: 4 }}>
                <Field label="school" value={r.school_name} onChangeText={(v) => set(i, { school_name: v.slice(0, 80) })} placeholder="the school's full name" autoCapitalize="words" />
                <Pressable hitSlop={8} onPress={() => set(i, { school_name: schoolName })}><T size={12.5} weight="bold" color={c.muted2}>it's here at {schoolName}</T></Pressable>
              </View>
            )}
            {i === 0 ? after : null}
          </View>
        );
      })}
      <Row gap={8}>
        {rows.length < 6 ? <Button small kind="soft" icon="plus" label="another degree or school" onPress={() => setRows([...rows, { ...fresh(), level: "masters", grad_year: (rows[rows.length - 1]?.grad_year ?? yr) + 1 }])} /> : null}
      </Row>
    </View>
  );
}

/** On a profile: the programs beyond the one the pills already show (a second degree, a school before this one). */
export function ProgramLines({ userId, schoolName, shortName, major }: { userId: string; schoolName?: string; shortName?: string; /** the major already shown under the name: one degree in that same major adds nothing (Dec 22) */ major?: string | null }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["programs", userId], queryFn: () => api.programs(userId), staleTime: 300_000 });
  const rows = q.data ?? [];
  // "the same school" however it's written (Rensselaer Polytechnic Institute / RPI / Rensselaer): only a second degree
  // or one from somewhere else needs this line; one degree here is already the major under the bio (Dec 11)
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z]/g, "");
  const initials = (x: string) => x.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").toLowerCase();
  const here = (n: string) => !schoolName || [schoolName, shortName ?? ""].filter(Boolean).some((s2) => norm(s2) === norm(n) || norm(n).startsWith(norm(s2)) || norm(s2).startsWith(norm(n)) || initials(n) === norm(s2));
  const elsewhere = (r: api.Program) => !here(r.school_name);
  const same = rows.length === 1 && !!major && rows[0].majors.some((m) => norm(m) === norm(major));
  if (rows.length < 2 && (same || !rows.some(elsewhere))) return null;
  return (
    <View style={{ gap: 4 }}>
      {rows.map((r, i) => (
        <Row key={r.id ?? i} gap={8} style={{ alignItems: "flex-start" }}>
          <View style={{ paddingTop: 3 }}><Icon name="cap" size={13} color={c.muted2} /></View>
          <T size={13.5} asis style={{ flex: 1 }} color={r.current ? c.ink : c.muted2}>{api.programLine(r, elsewhere(r))}{r.current ? "" : " · finished"}</T>
        </Row>
      ))}
    </View>
  );
}
