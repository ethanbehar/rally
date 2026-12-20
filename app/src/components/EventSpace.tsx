// An event's own space (Dec 20): the sections a host arranges on the event page, under the details and the live
// updates. A schedule that marks what's on now, a note, a picture (a lineup, a map), links (a survey, a stream),
// contacts (who's leading the trip, the mountain's number), a checklist of forms you tick off yourself.
// Each section is for everyone, or only for people who are going. Hosts add, edit, reorder and remove them here.
// Kept simple on purpose: a host types a section as plain lines, one thing per line (see src/lib/eventSpace.ts).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";
import * as api from "@/lib/api";
import { itemsText, nowIndex, parseItems, parseSchedule, scheduleText, showTime } from "@/lib/eventSpace";
import { cardFill, polished } from "@/lib/frost";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Tag } from "./Tag";
import { Button, PillSwitch, Row, Sheet, T, useToast } from "./ui";

const KINDS: { kind: api.EventBlockKind; label: string; icon: IconName; title: string; hint: string; ph: string }[] = [
  { kind: "schedule", label: "schedule", icon: "clock", title: "schedule", hint: "one per line: time, what, where", ph: "7pm · doors\n8pm · DJ Sam · main stage\n9:30pm · headliner" },
  { kind: "note", label: "note", icon: "list", title: "good to know", hint: "anything people should read", ph: "rentals: pick up at the shop by 8:30 with your id" },
  { kind: "picture", label: "picture", icon: "camera", title: "", hint: "a lineup, a map, a poster", ph: "a line under it (optional)" },
  { kind: "links", label: "links", icon: "link", title: "links", hint: "one per line: name | link", ph: "after-party survey | https://forms.gle/…\nlive stream | https://youtube.com/…" },
  { kind: "contacts", label: "contacts", icon: "phone", title: "who to find", hint: "one per line: name · role · phone", ph: "Maya R · trip lead · 518-555-0101\nski patrol · 802-555-0199" },
  { kind: "checklist", label: "checklist", icon: "check", title: "before you go", hint: "one per line: what | link (optional)", ph: "sign the waiver | https://…\nemergency contact form | https://…\nbring your student id" },
];
const kindOf = (k: api.EventBlockKind) => KINDS.find((x) => x.kind === k)!;

export function EventSpace({ event, canEdit }: { event: { id: string; starts_at: string }; canEdit: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["eventBlocks", event.id], queryFn: () => api.eventBlocks(event.id), staleTime: 30_000 });
  const blocks = q.data ?? [];
  const listIds = blocks.filter((b) => b.kind === "checklist").map((b) => b.id);
  const checks = useQuery({ queryKey: ["eventChecks", event.id, listIds.join(",")], queryFn: () => api.myBlockChecks(listIds), enabled: listIds.length > 0 });
  // the schedule's "now" moves with the clock
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const [edit, setEdit] = useState<(Partial<api.EventBlock> & { kind: api.EventBlockKind }) | null>(null);
  const [picking, setPicking] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["eventBlocks", event.id] });

  const tick = async (b: api.EventBlock, i: number) => {
    const key = `${b.id}:${i}`, on = !checks.data?.has(key);
    qc.setQueryData<Set<string>>(["eventChecks", event.id, listIds.join(",")], (old) => { const n = new Set(old ?? []); if (on) n.add(key); else n.delete(key); return n; });
    try { await api.setBlockCheck(b.id, i, on); } catch (e) { toast(friendlyError(e)); checks.refetch(); }
  };
  const move = async (i: number, d: -1 | 1) => {
    const a = blocks[i], b = blocks[i + d]; if (!a || !b) return;
    // positions can tie on older rows: give them clean, distinct places first
    const pa = i + d, pb = i;
    qc.setQueryData<api.EventBlock[]>(["eventBlocks", event.id], (old) => { const n = [...(old ?? [])]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
    try { await api.moveEventBlock({ ...a, position: pb }, { ...b, position: pa }); refresh(); } catch (e) { toast(friendlyError(e)); refresh(); }
  };

  if (!blocks.length && !canEdit) return null;
  const start = new Date(event.starts_at);
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) => {
        const k = kindOf(b.kind);
        const title = b.title ?? k.title;
        const at = b.kind === "schedule" ? nowIndex(b.body.rows ?? [], start) : -1;
        return (
          <View key={b.id} style={{ borderRadius: rad.lg, ...cardFill(c), padding: 14, gap: 10 }}>
            {title || b.audience === "going" || canEdit ? (
              <Row gap={8}>
                {title ? <T size={13} weight="black" color={c.muted2} asis style={{ flex: 1 }}>{title}</T> : <View style={{ flex: 1 }} />}
                {b.audience === "going" ? <Tag tone="people">going only</Tag> : null}
                {canEdit ? (
                  <Row gap={2}>
                    {i > 0 ? <Pressable accessibilityLabel="Move up" hitSlop={6} onPress={() => move(i, -1)} style={{ padding: 5, transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></Pressable> : null}
                    {i < blocks.length - 1 ? <Pressable accessibilityLabel="Move down" hitSlop={6} onPress={() => move(i, 1)} style={{ padding: 5, transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></Pressable> : null}
                    <Pressable accessibilityLabel={`Edit ${title || k.label}`} hitSlop={6} onPress={() => setEdit(b)} style={{ padding: 5 }}><Icon name="edit" size={14} color={c.muted2} /></Pressable>
                  </Row>
                ) : null}
              </Row>
            ) : null}

            {b.kind === "schedule" ? (
              <View style={{ gap: 2 }}>
                {(b.body.rows ?? []).map((r, ri) => {
                  const now = ri === at;
                  return (
                    <Row key={ri} gap={10} style={{ paddingVertical: 7, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: rad.sm, backgroundColor: now ? c.wheatSoft : "transparent", opacity: at > ri ? 0.5 : 1 }}>
                      <T size={13.5} weight="bold" color={now ? c.wheatInk : c.muted2} style={{ width: 62 }}>{showTime(r.at)}</T>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T size={15} weight={now ? "black" : "semi"} asis>{r.what}</T>
                        {r.where ? <T size={12.5} color={c.muted2} asis>{r.where}</T> : null}
                      </View>
                      {now ? <Tag tone="now">now</Tag> : null}
                    </Row>
                  );
                })}
              </View>
            ) : b.kind === "note" ? (
              <T size={15} asis style={{ lineHeight: 21 }}>{b.body.text}</T>
            ) : b.kind === "picture" ? (
              <View style={{ gap: 6 }}>
                {b.body.path ? <Pressable accessibilityLabel="Open the picture" onPress={() => Linking.openURL(publicUrl("media", b.body.path!)!).catch(() => {})}><Image source={{ uri: publicUrl("media", b.body.path)! }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="contain" /></Pressable> : null}
                {b.body.caption ? <T size={13} color={c.muted2} asis>{b.body.caption}</T> : null}
              </View>
            ) : b.kind === "links" ? (
              <View style={{ gap: 6 }}>
                {(b.body.items ?? []).map((it, ii) => (
                  <Pressable key={ii} accessibilityRole="link" onPress={() => it.url && Linking.openURL(it.url).catch(() => {})} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 12, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
                    <Icon name="external" size={14} color={c.ink} /><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{it.label}</T><Icon name="chevron" size={12} color={c.muted2} />
                  </Pressable>
                ))}
              </View>
            ) : b.kind === "contacts" ? (
              <View style={{ gap: 2 }}>
                {(b.body.items ?? []).map((it, ii) => (
                  <Row key={ii} gap={10} style={{ minHeight: 44 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T size={15} weight="bold" asis lines={1}>{it.label}</T>
                      {it.role ? <T size={12.5} color={c.muted2} asis lines={1}>{it.role}</T> : null}
                    </View>
                    {it.phone ? (
                      <Pressable accessibilityLabel={`Call ${it.label}`} onPress={() => Linking.openURL(`tel:${it.phone!.replace(/[^+\d]/g, "")}`).catch(() => {})} style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
                        <Icon name="phone" size={13} color={c.ink} /><T size={13} weight="bold" asis>{it.phone}</T>
                      </Pressable>
                    ) : null}
                  </Row>
                ))}
              </View>
            ) : (
              <View style={{ gap: 2 }}>
                {(b.body.items ?? []).map((it, ii) => {
                  const done = !!checks.data?.has(`${b.id}:${ii}`);
                  return (
                    <Row key={ii} gap={10} style={{ minHeight: 44 }}>
                      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={it.label} hitSlop={8} onPress={() => tick(b, ii)}
                        style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: done ? c.ink : "transparent", borderWidth: done ? 0 : 1.5, borderColor: c.grey1 }}>
                        {done ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}
                      </Pressable>
                      <T size={15} weight="semi" asis color={done ? c.muted2 : c.ink} style={{ flex: 1, textDecorationLine: done ? "line-through" : "none" }} onPress={() => tick(b, ii)}>{it.label}</T>
                      {it.url ? <Pressable accessibilityRole="link" accessibilityLabel={`Open ${it.label}`} onPress={() => Linking.openURL(it.url!).catch(() => {})} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: "center", ...polished(c), opacity: pressed ? 0.8 : 1 })}><T size={12.5} weight="bold">open</T></Pressable> : null}
                    </Row>
                  );
                })}
                {(b.body.items ?? []).length ? <T size={12} color={c.muted2}>only you see what you've ticked</T> : null}
              </View>
            )}
          </View>
        );
      })}

      {canEdit && blocks.length < 12 ? (
        <Pressable accessibilityRole="button" onPress={() => setPicking(true)} style={({ pressed }) => ({ minHeight: 48, borderRadius: rad.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.grey1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}>
          <Icon name="plus" size={13} color={c.muted2} stroke={2.6} />
          <T size={14} weight="bold" color={c.muted2}>{blocks.length ? "add a section" : "add a schedule, lineup, links or a checklist"}</T>
        </Pressable>
      ) : null}

      {/* what kind of section */}
      <Sheet open={picking} onClose={() => setPicking(false)} title="add a section" sub="shows on this event's page">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {KINDS.map((k) => (
            <Pressable key={k.kind} accessibilityRole="button" onPress={() => { setPicking(false); setTimeout(() => setEdit({ kind: k.kind, title: k.title, audience: "everyone", body: {} }), 220); }}
              style={({ pressed }) => ({ width: "48%", flexGrow: 1, padding: 12, gap: 4, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
              <Row gap={8}><Icon name={k.icon} size={15} color={c.ink} /><T size={15} weight="bold">{k.label}</T></Row>
              <T size={12.5} color={c.muted2}>{k.hint.replace(/^one per line: /, "")}</T>
            </Pressable>
          ))}
        </View>
      </Sheet>
      <BlockEditor event={event} block={edit} count={blocks.length} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />
    </View>
  );
}

function BlockEditor({ event, block, count, onClose, onSaved }: { event: { id: string }; block: (Partial<api.EventBlock> & { kind: api.EventBlockKind }) | null; count: number; onClose: () => void; onSaved: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [aud, setAud] = useState<"everyone" | "going">("everyone");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!block) return;
    setTitle(block.title ?? ""); setAud(block.audience ?? "everyone"); setPath(block.body?.path ?? null);
    setText(block.kind === "schedule" ? scheduleText(block.body?.rows) : block.kind === "note" ? block.body?.text ?? "" : block.kind === "picture" ? block.body?.caption ?? "" : itemsText(block.body?.items));
  }, [block]);
  if (!block) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const k = kindOf(block.kind);
  const body: api.EventBlock["body"] = block.kind === "schedule" ? { rows: parseSchedule(text) } : block.kind === "note" ? { text: text.trim().slice(0, 2000) }
    : block.kind === "picture" ? { ...(path ? { path } : null), ...(text.trim() ? { caption: text.trim().slice(0, 140) } : null) } : { items: parseItems(text, block.kind) };
  const n = block.kind === "schedule" ? body.rows!.length : block.kind === "note" ? (body.text ? 1 : 0) : block.kind === "picture" ? (path ? 1 : 0) : body.items!.length;
  const pick = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (r.canceled || !r.assets?.[0]) return;
      setBusy(true); setPath(await uploadImage("media", r.assets[0].uri, "events"));
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const save = async () => {
    if (!n || busy) return;
    setBusy(true);
    try { await api.saveEventBlock({ id: block.id, event_id: event.id, kind: block.kind, title, audience: aud, body, ...(block.id ? null : { position: count }) }); onSaved(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const box = { borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, paddingHorizontal: 12 } as const;
  return (
    <Sheet open onClose={onClose} title={block.id ? `edit ${k.label}` : k.label} sub={k.hint}>
      <View style={[box, { minHeight: 44, justifyContent: "center" }]}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Section title" value={title} onChangeText={setTitle} maxLength={60} placeholder={block.kind === "picture" ? "a title (optional) · lineup, map…" : "a title (optional)"} placeholderTextColor={c.ph} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
      </View>
      {block.kind === "picture" ? (
        <Pressable accessibilityRole="button" onPress={pick} style={({ pressed }) => ({ minHeight: 120, borderRadius: rad.md, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: c.soft, opacity: pressed || busy ? 0.7 : 1 })}>
          {path ? <Image source={{ uri: publicUrl("media", path)! }} style={{ width: "100%", height: 200 }} contentFit="contain" /> : <><Icon name="camera" size={20} color={c.muted2} /><T size={13.5} weight="bold" color={c.muted2}>{busy ? "adding…" : "pick a picture"}</T></>}
        </Pressable>
      ) : null}
      <View style={[box, { paddingVertical: 10 }]}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={k.hint} value={text} onChangeText={setText} multiline placeholder={k.ph} placeholderTextColor={c.ph} maxLength={3000}
          style={{ minHeight: block.kind === "picture" ? 40 : 130, fontSize: 16, lineHeight: 22, color: c.ink, fontFamily: fonts.body, outlineStyle: "none", textAlignVertical: "top" } as object} />
      </View>
      {block.kind !== "note" && block.kind !== "picture" ? <T size={12.5} color={c.muted2}>{n ? `${n} ${n === 1 ? "line" : "lines"} understood` : k.hint}</T> : null}
      <PillSwitch round options={[["everyone", "everyone sees it"], ["going", "only people going"]] as const} value={aud} onChange={setAud} height={38} size={13} />
      <Row gap={8}>
        {block.id ? <Button kind="danger" label="remove" onPress={async () => { try { await api.deleteEventBlock(block.id!); onSaved(); } catch (e) { toast(friendlyError(e)); } }} /> : null}
        <Button label={busy ? "saving…" : "save"} disabled={!n || busy} onPress={save} style={{ flex: 1 }} />
      </Row>
    </Sheet>
  );
}
