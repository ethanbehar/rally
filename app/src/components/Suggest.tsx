import { pol, polished } from "@/lib/frost";
// Profile fields that suggest as you type, the way LinkedIn does: start typing and pick from the list.
import { SavedTick } from "./ui";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { T } from "@/components/ui";
import { areaFor, searchTowns, type Town } from "@/lib/hometown";
import { fonts, useColors, rad } from "@/lib/theme";

export const MAJORS = [
  "aeronautical engineering", "applied physics", "architecture", "biochemistry and biophysics", "biology", "biomedical engineering",
  "building science", "business analytics", "business and management", "chemical engineering", "chemistry", "civil engineering",
  "cognitive science", "communication and media", "computer science", "computer systems engineering", "design, innovation and society",
  "economics", "electrical engineering", "electronic arts", "environmental engineering", "environmental science", "games and simulation arts and sciences",
  "geology", "hydrogeology", "industrial and management engineering", "information technology and web science", "materials engineering",
  "mathematics", "mechanical engineering", "music", "nuclear engineering", "philosophy", "physics", "psychological science",
  "science, technology and society", "sustainability studies", "undeclared", "accounting", "finance", "marketing", "nursing", "political science",
  "history", "english", "sociology", "data science", "statistics", "neuroscience", "public health", "art", "film", "journalism",
];
export const PRONOUNS = ["he/him", "she/her", "they/them", "he/they", "she/they", "ask me"];

function Box({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="bold" color={c.muted2}>{label}</T>
      {children}
      {hint ? <T size={12} color={c.muted2}>{hint}</T> : null}
    </View>
  );
}

/** Type to filter a list; pick one. You can still keep your own wording if nothing fits. */
export function SuggestField({ label, value, onChange, options, placeholder, hint, saved }: { label: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; hint?: string; saved?: boolean }) {
  const c = useColors();
  const [focus, setFocus] = useState(false);
  const q = value.trim().toLowerCase();
  const hits = q ? options.filter((o) => o.toLowerCase() !== q && (o.toLowerCase().startsWith(q) || o.toLowerCase().split(/[ ,]+/).some((w) => w.startsWith(q)))).slice(0, 5) : [];
  return (
    <Box label={label} hint={hint}>
      <View>
      <TextInput maxFontSizeMultiplier={1.3} value={value} onChangeText={onChange} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} placeholder={placeholder} placeholderTextColor={c.ph}
        style={{ minHeight: 42, paddingHorizontal: 12, paddingRight: saved ? 38 : 12, borderRadius: rad.md, borderWidth: 1, borderColor: focus ? c.ink : c.line, backgroundColor: c.card, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {saved ? <SavedTick top={14} /> : null}
      </View>

      {focus && hits.length ? <List rows={hits.map((h) => ({ key: h, title: h }))} onPick={(r) => onChange(r.title)} /> : null}
    </Box>
  );
}

function List({ rows, onPick }: { rows: { key: string; title: string; right?: string }[]; onPick: (r: { key: string; title: string; right?: string }) => void }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      {rows.map((r, i) => (
        <Pressable key={r.key} onPress={() => onPick(r)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
          <T size={14.5} weight="semi" asis lines={1} style={{ flex: 1 }}>{r.title}</T>
          {r.right ? <T size={12} color={c.muted2}>{r.right}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Pick from a few. */
export function ChipPick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  const c = useColors();
  return (
    <Box label={label}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((o) => (
          <Pressable key={o} onPress={() => onChange(value === o ? "" : o)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1.5, borderColor: value === o ? c.ink : c.line, ...pol(c, value === o ? c.ink : c.card)}}>
            <T size={13} weight="bold" color={value === o ? c.bg : c.ink}>{o}</T>
          </Pressable>
        ))}
      </View>
    </Box>
  );
}

/** Type your town; we save the area around it. */
export function HometownField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Town[]>([]);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setRows([]); return; }
    const t = setTimeout(() => { ctl.current?.abort(); ctl.current = new AbortController(); searchTowns(q, ctl.current.signal).then(setRows); }, 280);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Box label="from" hint="we show the area, not your exact town">
      {value && !q ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 42, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <T size={12.5} color={c.muted2}>shows as</T>
          <View style={{ paddingHorizontal: 9, height: 26, borderRadius: rad.sm, ...polished(c), justifyContent: "center" }}><T size={13.5} weight="bold" asis>from {value}</T></View>
          <View style={{ flex: 1 }} />
          <T size={13} weight="bold" color={c.muted2} onPress={() => onChange("")}>change</T>
        </View>
      ) : (
        <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={(v) => setQ(v.slice(0, 40))} placeholder="search your hometown" placeholderTextColor={c.ph} autoCorrect={false}
          style={{ minHeight: 42, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      )}
      {q && rows.length ? <List rows={rows.map((t) => ({ key: `${t.name}${t.state}${t.cc}${t.lat}`, title: [t.name, t.cc === "us" ? t.state : t.country].filter(Boolean).join(", "), right: areaFor(t) }))}
        onPick={(r) => { onChange(r.right ?? ""); setQ(""); setRows([]); }} /> : null}
      {q.trim().length >= 2 && !rows.length ? <T size={12.5} color={c.muted2}>keep typing · try the town and state</T> : null}
    </Box>
  );
}
