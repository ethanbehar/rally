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
import { router } from "expo-router";
import { formKey, itemsText, nowIndex, parseItems, parsePoll, parseSchedule, pollText, scheduleText, showTime } from "@/lib/eventSpace";
import { useFriends, useOrg } from "@/hooks/data";
import { cardFill, polished } from "@/lib/frost";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Tag } from "./Tag";
import { Avatar, Button, PillSwitch, Row, Sheet, T, useToast } from "./ui";

const KINDS: { kind: api.EventBlockKind; label: string; icon: IconName; title: string; hint: string; ph: string }[] = [
  { kind: "schedule", label: "schedule", icon: "clock", title: "schedule", hint: "one per line: time, what, where", ph: "7pm · doors\n8pm · DJ Sam · main stage\n9:30pm · headliner" },
  { kind: "note", label: "note", icon: "list", title: "good to know", hint: "anything people should read", ph: "rentals: pick up at the shop by 8:30 with your id" },
  { kind: "picture", label: "picture", icon: "camera", title: "", hint: "a lineup, a map, a poster", ph: "a line under it (optional)" },
  { kind: "links", label: "links", icon: "link", title: "links", hint: "one per line: name | link", ph: "after-party survey | https://forms.gle/…\nlive stream | https://youtube.com/…" },
  { kind: "contacts", label: "contacts", icon: "phone", title: "who to find", hint: "one per line: name · role · phone", ph: "Maya R · trip lead · 518-555-0101\nski patrol · 802-555-0199" },
  { kind: "checklist", label: "checklist", icon: "check", title: "before you go", hint: "one per line: what | link | yearly (if it's once a year)", ph: "trip waiver | https://…\nemergency contact form | https://… | yearly\nbring your student id" },
  { kind: "people", label: "people", icon: "people", title: "who's running it", hint: "pick people on rally", ph: "" },
  { kind: "poll", label: "poll", icon: "poll", title: "", hint: "the question, then one choice per line", ph: "best act so far?\nDJ Sam\nthe headliner\nopen mic" },
  { kind: "photos", label: "photos", icon: "camera", title: "photos", hint: "everyone's photos from the event, as they come in", ph: "" },
  { kind: "chat", label: "chat", icon: "chat", title: "", hint: "one chat for this event (good for a trip or a planning group)", ph: "" },
];
const kindOf = (k: api.EventBlockKind) => KINDS.find((x) => x.kind === k)!;

export function EventSpace({ event, canEdit, empty }: { event: { id: string; starts_at: string; org_id?: string | null }; canEdit: boolean; /** say so when there is nothing in it yet (used when the space is the first thing on the page) */ empty?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["eventBlocks", event.id], queryFn: () => api.eventBlocks(event.id), staleTime: 30_000 });
  const blocks = q.data ?? [];
  const listIds = blocks.filter((b) => b.kind === "checklist").map((b) => b.id);
  const checks = useQuery({ queryKey: ["eventChecks", event.id, listIds.join(",")], queryFn: () => api.myBlockChecks(listIds), enabled: listIds.length > 0 });
  // forms that are once a year for this org: ticked once, ticked on every trip
  const yearly = useQuery({ queryKey: ["orgForms", event.org_id], queryFn: () => api.orgFormChecks(event.org_id!), enabled: !!event.org_id && blocks.some((b) => b.kind === "checklist" && (b.body.items ?? []).some((i) => i.keep)) });
  // the schedule's "now" moves with the clock
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const [edit, setEdit] = useState<(Partial<api.EventBlock> & { kind: api.EventBlockKind }) | null>(null);
  const [picking, setPicking] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["eventBlocks", event.id] });

  const isDone = (b: api.EventBlock, i: number) => { const it = b.body.items?.[i]; return it?.keep && event.org_id ? !!yearly.data?.has(formKey(it.label)) : !!checks.data?.has(`${b.id}:${i}`); };
  const tick = async (b: api.EventBlock, i: number) => {
    const it = b.body.items?.[i];
    if (it?.keep && event.org_id) {
      const k = formKey(it.label), on = !yearly.data?.has(k);
      qc.setQueryData<Set<string>>(["orgForms", event.org_id], (old) => { const n = new Set(old ?? []); if (on) n.add(k); else n.delete(k); return n; });
      try { await api.setOrgFormCheck(event.org_id, k, on); } catch (e) { toast(friendlyError(e)); yearly.refetch(); }
      return;
    }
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

  if (!blocks.length && !canEdit) return empty ? <T size={14} color={c.muted2}>nothing here yet · the schedule, sign-ups, polls and photos show up here once the hosts add them</T> : null;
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
            ) : b.kind === "poll" ? (
              <PollBlock b={b} />
            ) : b.kind === "people" ? (
              <PeopleBlock b={b} />
            ) : b.kind === "photos" ? (
              <PhotosBlock eventId={event.id} />
            ) : b.kind === "chat" ? (
              <Button kind="denim" icon="chat" label="open the event chat" onPress={async () => { try { router.push(`/chat/${await api.eventRoomJoin(b.id)}` as never); } catch (e) { toast(friendlyError(e)); } }} />
            ) : (
              <View style={{ gap: 2 }}>
                {(b.body.items ?? []).map((it, ii) => {
                  const done = isDone(b, ii);
                  return (
                    <Row key={ii} gap={10} style={{ minHeight: 44 }}>
                      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={it.label} hitSlop={8} onPress={() => tick(b, ii)}
                        style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: done ? c.ink : "transparent", borderWidth: done ? 0 : 1.5, borderColor: c.grey1 }}>
                        {done ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}
                      </Pressable>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T size={15} weight="semi" asis color={done ? c.muted2 : c.ink} style={{ textDecorationLine: done ? "line-through" : "none" }} onPress={() => tick(b, ii)}>{it.label}</T>
                        {it.keep ? <T size={12} color={c.muted2}>{done ? "done for this year" : "once a year · covers every trip"}</T> : null}
                      </View>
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

function BlockEditor({ event, block, count, onClose, onSaved }: { event: { id: string; org_id?: string | null }; block: (Partial<api.EventBlock> & { kind: api.EventBlockKind }) | null; count: number; onClose: () => void; onSaved: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [aud, setAud] = useState<"everyone" | "going">("everyone");
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<{ id: string; role?: string }[]>([]);
  const org = useOrg(block?.kind === "people" && event.org_id ? event.org_id : "");
  const friends = useFriends();
  useEffect(() => {
    if (!block) return;
    setTitle(block.title ?? ""); setAud(block.audience ?? "everyone"); setPath(block.body?.path ?? null);
    setPeople(block.body?.people ?? []);
    setText(block.kind === "schedule" ? scheduleText(block.body?.rows) : block.kind === "note" ? block.body?.text ?? "" : block.kind === "picture" ? block.body?.caption ?? "" : block.kind === "poll" ? pollText(block.body?.question, block.body?.options) : itemsText(block.body?.items));
  }, [block]);
  if (!block) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const k = kindOf(block.kind);
  const body: api.EventBlock["body"] = block.kind === "schedule" ? { rows: parseSchedule(text) } : block.kind === "note" ? { text: text.trim().slice(0, 2000) }
    : block.kind === "picture" ? { ...(path ? { path } : null), ...(text.trim() ? { caption: text.trim().slice(0, 140) } : null) }
    : block.kind === "poll" ? parsePoll(text) : block.kind === "people" ? { people } : block.kind === "photos" ? {} : block.kind === "chat" ? { ...(block.body?.thread_id ? { thread_id: block.body.thread_id } : null) }
    : { items: parseItems(text, block.kind) };
  const n = block.kind === "schedule" ? body.rows!.length : block.kind === "note" ? (body.text ? 1 : 0) : block.kind === "picture" ? (path ? 1 : 0)
    : block.kind === "poll" ? (body.question && (body.options?.length ?? 0) >= 2 ? body.options!.length : 0) : block.kind === "people" ? people.length : block.kind === "photos" || block.kind === "chat" ? 1 : body.items!.length;
  // who can be picked: the org's own people for an org's event, otherwise your friends
  const pickable: { id: string; full_name: string; avatar_path: string | null; role?: string }[] = block.kind !== "people" ? []
    : event.org_id ? ((org.data)?.members ?? []).map((m: any) => ({ ...m.user, role: m.title || (m.role !== "member" ? m.role : undefined) })).filter((u: any) => u?.id)
    : (friends.data ?? []).map((f) => ({ id: f.id, full_name: f.full_name, avatar_path: f.avatar_path ?? null }));
  const typed = block.kind !== "people" && block.kind !== "photos" && block.kind !== "chat";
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
      {block.kind === "people" ? (
        <View style={{ maxHeight: 280, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "scroll" as never }}>
          {pickable.length ? pickable.slice(0, 60).map((u, i) => {
            const on = people.some((p) => p.id === u.id);
            return (
              <Pressable key={u.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPeople(on ? people.filter((p) => p.id !== u.id) : [...people, { id: u.id, ...(u.role ? { role: u.role } : null) }].slice(0, 12))}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                <Avatar name={u.full_name} path={u.avatar_path} size={30} />
                <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{u.full_name}</T>{u.role ? <T size={12} color={c.muted2} asis>{u.role}</T> : null}</View>
                <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : "transparent", borderWidth: on ? 0 : 1.5, borderColor: c.grey1 }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
              </Pressable>
            );
          }) : <T size={13.5} color={c.muted2} center style={{ padding: 16 }}>{event.org_id ? "loading the org's people…" : "add friends on rally to list them here"}</T>}
        </View>
      ) : null}
      {block.kind === "photos" ? <T size={14} color={c.muted2}>shows the photos people add to this event, newest first, with a button to add theirs.</T> : null}
      {block.kind === "chat" ? <T size={14} color={c.muted2}>adds a button that opens one chat for this event. people join when they tap it. for an org's regular events its main chat is usually enough: it already shows what's happening now at the top.</T> : null}
      {typed ? (
      <View style={[box, { paddingVertical: 10 }]}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={k.hint} value={text} onChangeText={setText} multiline placeholder={k.ph} placeholderTextColor={c.ph} maxLength={3000}
          style={{ minHeight: block.kind === "picture" ? 40 : 130, fontSize: 16, lineHeight: 22, color: c.ink, fontFamily: fonts.body, outlineStyle: "none", textAlignVertical: "top" } as object} />
      </View>
      ) : null}
      {typed && block.kind !== "note" && block.kind !== "picture" ? <T size={12.5} color={c.muted2}>{n ? (block.kind === "poll" ? `${n} choices` : `${n} ${n === 1 ? "line" : "lines"} understood`) : k.hint}</T> : null}
      <PillSwitch round options={[["everyone", "everyone sees it"], ["going", "only people going"]] as const} value={aud} onChange={setAud} height={38} size={13} />
      <Row gap={8}>
        {block.id ? <Button kind="danger" label="remove" onPress={async () => { try { await api.deleteEventBlock(block.id!); onSaved(); } catch (e) { toast(friendlyError(e)); } }} /> : null}
        <Button label={busy ? "saving…" : "save"} disabled={!n || busy} onPress={save} style={{ flex: 1 }} />
      </Row>
    </Sheet>
  );
}

function PollBlock({ b }: { b: api.EventBlock }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["eventPoll", b.id], queryFn: () => api.eventPoll(b.id), staleTime: 15_000 });
  const st = q.data ?? { counts: {}, mine: null };
  const total = Object.values(st.counts).reduce((x, y) => x + y, 0);
  const voted = st.mine !== null && st.mine !== undefined;
  const pick = async (i: number) => {
    qc.setQueryData<api.PollState>(["eventPoll", b.id], (old) => { const o = old ?? { counts: {}, mine: null }; const cts = { ...o.counts }; if (o.mine !== null && o.mine !== undefined) cts[String(o.mine)] = Math.max(0, (cts[String(o.mine)] ?? 1) - 1); cts[String(i)] = (cts[String(i)] ?? 0) + 1; return { counts: cts, mine: i }; });
    try { qc.setQueryData(["eventPoll", b.id], await api.eventPollVote(b.id, i)); } catch (e) { toast(friendlyError(e)); q.refetch(); }
  };
  return (
    <View style={{ gap: 8 }}>
      <T size={17} weight="display" asis style={{ lineHeight: 22 }}>{b.body.question}</T>
      {(b.body.options ?? []).map((o, i) => {
        const n = st.counts[String(i)] ?? 0, mine = st.mine === i, pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: mine }} onPress={() => pick(i)} style={({ pressed }) => ({ minHeight: 46, borderRadius: 23, overflow: "hidden", justifyContent: "center", backgroundColor: c.card, borderWidth: mine ? 1.5 : 1, borderColor: mine ? c.ink : c.div, opacity: pressed ? 0.8 : 1 })}>
            {voted ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: mine ? c.wheatSoft : c.soft }} /> : null}
            <Row gap={8} style={{ paddingHorizontal: 16 }}>
              <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{o}</T>
              {voted ? <T size={13} weight="bold" color={c.muted2}>{pct}%</T> : null}
            </Row>
          </Pressable>
        );
      })}
      <T size={12} color={c.muted2}>{voted ? `${total} ${total === 1 ? "vote" : "votes"} · tap another to change yours` : "tap one to see how it's going"}</T>
    </View>
  );
}

function PeopleBlock({ b }: { b: api.EventBlock }) {
  const c = useColors();
  const ids = (b.body.people ?? []).map((p) => p.id);
  const q = useQuery({ queryKey: ["peopleByIds", ids.join(",")], queryFn: () => api.peopleByIds(ids), enabled: ids.length > 0, staleTime: 5 * 60_000 });
  const by = new Map((q.data ?? []).map((u) => [u.id, u]));
  return (
    <View style={{ gap: 2 }}>
      {(b.body.people ?? []).map((p) => {
        const u = by.get(p.id); if (!u) return null;
        return (
          <Pressable key={p.id} accessibilityRole="link" onPress={() => router.push(`/u/${p.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
            <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{p.role ? <T size={12.5} color={c.muted2} asis lines={1}>{p.role}</T> : null}</View>
            <Icon name="chevron" size={12} color={c.muted2} />
          </Pressable>
        );
      })}
    </View>
  );
}

function PhotosBlock({ eventId }: { eventId: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["recapPhotos", eventId], queryFn: () => api.recapPhotos(eventId), staleTime: 30_000, refetchInterval: 60_000 });
  const photos = [...(q.data ?? [])].reverse().slice(0, 9);
  return (
    <View style={{ gap: 10 }}>
      {photos.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {photos.map((ph, i) => (
            <Pressable key={ph.path + i} accessibilityLabel={`Photo ${i + 1}`} onPress={() => router.push(`/recap/${eventId}` as never)} style={{ width: "32.4%", aspectRatio: 1, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>
              <Image source={{ uri: publicUrl("media", ph.path)! }} style={{ flex: 1 }} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      ) : <T size={14} color={c.muted2}>no photos yet · be the first</T>}
      <Button kind="soft" icon="camera" label={photos.length ? "see them all · add yours" : "add a photo"} onPress={() => router.push(`/recap/${eventId}` as never)} />
    </View>
  );
}
