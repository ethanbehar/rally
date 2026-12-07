// The sections of an org's page: what the club is, how to join, a note from an officer, questions people ask, the
// parts of the club (each sport, team or committee), when it meets, how to reach it, where its spaces are. Officers
// add, order and edit them; everyone else reads them.
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import type { PageSection } from "@/lib/api";
import { rad, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Button, Field, Row, Sheet, T } from "./ui";

type Kind = PageSection["kind"];
/** kind → what it's called when you add one, a starting title, its icon, and what each item field means */
const KINDS: Record<Kind, { add: string; hint: string; title: string; icon: IconName; fields?: [string, string?, string?]; body?: string }> = {
  text: { add: "a section of text", hint: "what you do, who it's for, how to join, your history", title: "what we do", icon: "list", body: "write a few lines" },
  note: { add: "a note from an officer", hint: "a message in someone's own words", title: "a note from the president", icon: "chat", body: "what do you want people to know?" },
  faq: { add: "questions people ask", hint: "do i need experience? what does it cost?", title: "questions people ask", icon: "shrug", fields: ["the question", "the answer"] },
  list: { add: "parts of the club", hint: "each sport, team, committee or trip", title: "what's in the club", icon: "layers", fields: ["its name", "a line or two about it"] },
  meetings: { add: "when we meet", hint: "weekly meetings, practices, regular trips", title: "when we meet", icon: "cal", fields: ["what", "when (e.g. tuesdays 7 pm)", "where"] },
  contact: { add: "how to reach us", hint: "email, instagram, a website, a form", title: "get in touch", icon: "mail", fields: ["what it is (e.g. email)", "the address or link"] },
  spaces: { add: "our spaces", hint: "a room, a gear locker, a field", title: "where to find us", icon: "pin", fields: ["the place", "where it is, and when it's open"] },
};
const QUICK: [string, Kind][] = [["what we do", "text"], ["who it's for", "text"], ["how to join", "text"], ["what it costs", "text"], ["our history", "text"]];
export const ACCENTS = ["#4E4440", "#C4747A", "#3d7480", "#8A6D3B", "#5E7A52", "#6B5B95"];

const openLink = (v: string) => {
  const s = v.trim();
  const url = /^https?:\/\//i.test(s) ? s : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? `mailto:${s}` : /^@[\w.]+$/.test(s) ? `https://instagram.com/${s.slice(1)}` : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : null;
  if (url) Linking.openURL(url).catch(() => {});
};

/** The sections as everyone sees them. */
export function OrgSectionsView({ sections, accent }: { sections?: PageSection[]; accent?: string }) {
  const c = useColors();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const tint = accent || c.ink;
  const rows = (sections ?? []).filter((s) => (s.body ?? "").trim() || (s.items ?? []).some((i) => i.a.trim()));
  if (!rows.length) return null;
  return (
    <View style={{ gap: 20 }}>
      {rows.map((s) => {
        const items = (s.items ?? []).filter((i) => i.a.trim());
        return (
          <View key={s.id} style={{ gap: 8 }}>
            <Row gap={8}><View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: tint }} /><T size={16} weight="black" asis>{s.title}</T></Row>
            {s.kind === "note" ? (
              <View style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                <T size={15} asis style={{ lineHeight: 22 }}>{s.body}</T>
                {s.by ? <T size={13} weight="bold" color={c.muted2} asis>{s.by}</T> : null}
              </View>
            ) : s.body?.trim() ? <T size={15} asis style={{ lineHeight: 22 }}>{s.body}</T> : null}
            {s.kind === "faq" ? items.map((i, k) => (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ expanded: !!open[s.id + k] }} onPress={() => setOpen({ ...open, [s.id + k]: !open[s.id + k] })} style={{ paddingVertical: 10, borderTopWidth: k ? 1 : 0, borderTopColor: c.div, gap: 6 }}>
                <Row gap={8}><T size={15} weight="bold" asis style={{ flex: 1 }}>{i.a}</T><View style={{ transform: [{ rotate: open[s.id + k] ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted} /></View></Row>
                {open[s.id + k] && i.b ? <T size={14.5} color={c.muted} asis style={{ lineHeight: 21 }}>{i.b}</T> : null}
              </Pressable>
            )) : s.kind === "list" ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {items.map((i, k) => (
                  <View key={k} style={{ flexGrow: 1, flexBasis: i.b ? "100%" : "45%", padding: 12, gap: 3, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                    <T size={15} weight="bold" asis>{i.a}</T>
                    {i.b ? <T size={13.5} color={c.muted} asis style={{ lineHeight: 19 }}>{i.b}</T> : null}
                  </View>
                ))}
              </View>
            ) : s.kind === "meetings" || s.kind === "spaces" ? items.map((i, k) => (
              <Row key={k} gap={10} style={{ alignItems: "flex-start", paddingVertical: 4 }}>
                <View style={{ width: 32, height: 32, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={s.kind === "meetings" ? "cal" : "pin"} size={15} color={tint} /></View>
                <View style={{ flex: 1 }}>
                  <T size={15} weight="bold" asis>{i.a}</T>
                  {[i.b, i.c].filter(Boolean).length ? <T size={13.5} color={c.muted2} asis>{[i.b, i.c].filter(Boolean).join(" · ")}</T> : null}
                </View>
              </Row>
            )) : s.kind === "contact" ? items.map((i, k) => (
              <Pressable key={k} accessibilityRole="link" onPress={() => openLink(i.b || i.a)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                <T size={13} weight="bold" color={c.muted2} asis>{i.a}</T>
                <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, textAlign: "right" }}>{i.b}</T>
                <Icon name="external" size={13} color={c.muted} />
              </Pressable>
            )) : null}
          </View>
        );
      })}
    </View>
  );
}

/** For officers: add, order, edit and remove sections. `onChange` gets the whole new list. */
export function OrgSectionsEditor({ sections, onChange, accent, onAccent }: { sections: PageSection[]; onChange: (next: PageSection[]) => void; accent?: string; onAccent: (hex: string) => void }) {
  const c = useColors();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<PageSection | null>(null);
  const start = (kind: Kind, title?: string) => { setAdding(false); setEdit({ id: Math.random().toString(36).slice(2, 10), kind, title: title ?? KINDS[kind].title, body: "", items: KINDS[kind].fields ? [{ a: "" }] : undefined }); };
  const put = (s: PageSection) => {
    const clean = { ...s, title: s.title.trim() || KINDS[s.kind].title, body: s.body?.trim() || undefined, by: s.by?.trim() || undefined, items: s.items?.filter((i) => i.a.trim()).map((i) => ({ a: i.a.trim(), b: i.b?.trim() || undefined, c: i.c?.trim() || undefined })) };
    onChange(sections.some((x) => x.id === s.id) ? sections.map((x) => (x.id === s.id ? clean : x)) : [...sections, clean]);
    setEdit(null);
  };
  const move = (i: number, d: number) => { const n = [...sections]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const k = edit ? KINDS[edit.kind] : null;
  const setItem = (i: number, patch: Partial<{ a: string; b: string; c: string }>) => setEdit({ ...edit!, items: (edit!.items ?? []).map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  return (
    <View style={{ gap: 8 }}>
      {sections.map((s, i) => (
        <Row key={s.id} gap={8} style={{ minHeight: 52, paddingLeft: 12, paddingRight: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Icon name={KINDS[s.kind].icon} size={16} color={c.muted} />
          <Pressable accessibilityLabel={`Edit ${s.title}`} onPress={() => setEdit({ ...s, items: s.items ? [...s.items] : KINDS[s.kind].fields ? [{ a: "" }] : undefined })} style={{ flex: 1, minHeight: 52, justifyContent: "center" }}>
            <T size={15} weight="bold" asis lines={1}>{s.title}</T>
            <T size={12} color={c.muted2} lines={1}>{s.items?.length ? `${s.items.length} ${s.items.length === 1 ? "item" : "items"}` : s.body ? s.body.slice(0, 50) : "empty"}</T>
          </Pressable>
          <Pressable accessibilityLabel="Move up" disabled={!i} hitSlop={4} onPress={() => move(i, -1)} style={{ width: 34, height: 40, alignItems: "center", justifyContent: "center", opacity: i ? 1 : 0.25, transform: [{ rotate: "90deg" }] }}><Icon name="back" size={14} color={c.ink} /></Pressable>
          <Pressable accessibilityLabel="Move down" disabled={i === sections.length - 1} hitSlop={4} onPress={() => move(i, 1)} style={{ width: 34, height: 40, alignItems: "center", justifyContent: "center", opacity: i === sections.length - 1 ? 0.25 : 1, transform: [{ rotate: "-90deg" }] }}><Icon name="back" size={14} color={c.ink} /></Pressable>
        </Row>
      ))}
      {sections.length < 24 ? <Button small kind="outline" icon="plus" label="add a section" onPress={() => setAdding(true)} /> : null}
      <Row gap={8} style={{ marginTop: 4 }}>
        <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>accent colour</T>
        {ACCENTS.map((hex) => <Pressable key={hex} accessibilityLabel={`Accent ${hex}`} accessibilityState={{ selected: (accent ?? ACCENTS[0]) === hex }} onPress={() => onAccent(hex)} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: hex, borderWidth: 3, borderColor: (accent ?? ACCENTS[0]) === hex ? c.edge : c.bg }} />)}
      </Row>

      <Sheet open={adding} onClose={() => setAdding(false)} title="add a section" sub="start from one of these and make it yours">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {QUICK.map(([t, kind]) => <Pressable key={t} onPress={() => start(kind, t)} style={{ height: 36, paddingHorizontal: 13, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center" }}><T size={13.5} weight="bold">{t}</T></Pressable>)}
        </View>
        {(Object.keys(KINDS) as Kind[]).filter((x) => x !== "text").map((kind) => (
          <Pressable key={kind} onPress={() => start(kind)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name={KINDS[kind].icon} size={17} color={c.ink} />
            <View style={{ flex: 1 }}><T size={15} weight="bold">{KINDS[kind].add}</T><T size={12.5} color={c.muted2}>{KINDS[kind].hint}</T></View>
          </Pressable>
        ))}
        <Pressable onPress={() => start("text", "")} style={{ height: 40, justifyContent: "center" }}><T size={13.5} weight="bold" color={c.muted2}>or start a blank section with your own heading</T></Pressable>
      </Sheet>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && sections.some((x) => x.id === edit.id) ? "edit section" : "new section"}>
        {edit && k ? (
          <>
            <Field label="heading" value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v.slice(0, 60) })} placeholder={k.title} />
            {k.body || edit.kind === "list" || edit.kind === "meetings" ? <Field label={k.body ? "text" : "a line above the list (optional)"} value={edit.body ?? ""} onChangeText={(v) => setEdit({ ...edit, body: v.slice(0, 1500) })} multiline placeholder={k.body ?? ""} /> : null}
            {edit.kind === "note" ? <Field label="from" value={edit.by ?? ""} onChangeText={(v) => setEdit({ ...edit, by: v.slice(0, 60) })} placeholder="your name and role" autoCapitalize="words" /> : null}
            {k.fields ? (edit.items ?? []).map((it, i) => (
              <View key={i} style={{ gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><Field value={it.a} onChangeText={(v) => setItem(i, { a: v.slice(0, 120) })} placeholder={k.fields![0]} /></View>
                  <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={() => setEdit({ ...edit, items: (edit.items ?? []).filter((_, n) => n !== i) })} style={{ width: 32, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
                </Row>
                {k.fields![1] ? <Field value={it.b ?? ""} onChangeText={(v) => setItem(i, { b: v.slice(0, 400) })} placeholder={k.fields![1]} multiline={edit.kind === "faq" || edit.kind === "list"} autoCapitalize={edit.kind === "contact" ? "none" : undefined} /> : null}
                {k.fields![2] ? <Field value={it.c ?? ""} onChangeText={(v) => setItem(i, { c: v.slice(0, 120) })} placeholder={k.fields![2]} /> : null}
              </View>
            )) : null}
            {k.fields && (edit.items ?? []).length < 20 ? <Button small kind="soft" icon="plus" label="add another" onPress={() => setEdit({ ...edit, items: [...(edit.items ?? []), { a: "" }] })} /> : null}
            <Row gap={8}>
              {sections.some((x) => x.id === edit.id) ? <Button kind="outline" label="remove" style={{ flex: 1 }} onPress={() => { onChange(sections.filter((x) => x.id !== edit.id)); setEdit(null); }} /> : null}
              <Button label="save" style={{ flex: 2 }} onPress={() => put(edit)} />
            </Row>
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
