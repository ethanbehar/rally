// How a school's map opens: how far in, and its named areas (a second campus, or parts of a big spread-out one).
// Areas are found by name, the same way a new school's own spot is.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Field, Row, Sheet, T, useToast } from "./ui";

const SIZES: [number, string, string][] = [[0.008, "one campus", "you can walk across it"], [0.018, "a big campus", "a shuttle or a long walk across"], [0.04, "across a city", "buildings spread through town"]];
type Area = { name: string; lat: number; lng: number; span?: number };

export function SchoolMapSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const school = useSchool();
  const d = school.data as any;
  const [span, setSpan] = useState(0.008);
  const [areas, setAreas] = useState<Area[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && d) { setSpan(Number(d.map_span) || 0.008); setAreas(Array.isArray(d.areas) ? d.areas : []); setName(""); } }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    const n = name.trim(); if (n.length < 2) return;
    setBusy(true);
    // "Tandon" alone finds nothing useful; "Tandon, New York University, Brooklyn" does
    const hit = (await api.findSchoolSpot(`${n}, ${d?.name ?? ""}`, d?.city ?? undefined)) ?? (await api.findSchoolSpot(n, d?.city ?? undefined));
    setBusy(false);
    if (!hit) { toast("couldn't find that place. try its street or neighbourhood"); return; }
    setAreas([...areas, { name: n.slice(0, 24), lat: hit.lat, lng: hit.lng, span: 0.008 }]); setName("");
  };
  const save = async () => {
    setBusy(true);
    try { await api.adminSchoolMap(d.id, span, areas); await qc.invalidateQueries({ queryKey: ["school"] }); toast("map saved"); onClose(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="this school's map" sub="how far in it opens, and the areas people can jump between">
      <View style={{ gap: 6 }}>
        {SIZES.map(([v, title, sub]) => (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: span === v }} onPress={() => setSpan(v)} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1.5, borderColor: span === v ? c.ink : c.edge, backgroundColor: c.card }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: span === v ? c.ink : c.edge, alignItems: "center", justifyContent: "center" }}>{span === v ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}</View>
            <View style={{ flex: 1 }}><T size={15} weight="bold">{title}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
          </Pressable>
        ))}
      </View>
      <T size={13} weight="bold" color={c.muted2} style={{ marginTop: 4 }}>areas{areas.length ? ` · ${areas.length}` : ""}</T>
      <T size={12.5} color={c.muted2}>leave this empty for a school in one place. add one for each other campus or part of town (brooklyn, the medical campus) and the map gets buttons to fly between them.</T>
      {areas.map((a, i) => (
        <Row key={a.name + i} gap={10} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
          <Icon name="pin" size={14} color={c.muted} /><T size={14.5} weight="bold" asis style={{ flex: 1 }}>{a.name}</T>
          <T size={12} color={c.muted2}>{a.lat.toFixed(3)}, {a.lng.toFixed(3)}</T>
          <Pressable accessibilityLabel={`Remove ${a.name}`} hitSlop={10} onPress={() => setAreas(areas.filter((_, k) => k !== i))}><Icon name="close" size={13} color={c.muted2} /></Pressable>
        </Row>
      ))}
      <Row gap={8} style={{ alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}><Field label="add an area" value={name} onChangeText={setName} placeholder="e.g. brooklyn campus" onSubmitEditing={add} /></View>
        <Button small kind="soft" label={busy ? "…" : "find"} disabled={busy || name.trim().length < 2} onPress={add} />
      </Row>
      <Button label={busy ? "saving…" : "save"} disabled={busy} onPress={save} />
    </Sheet>
  );
}
