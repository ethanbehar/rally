// The student wishlist: what students want fixed or added on campus, upvoted. Officials and candidates (campus mods
// list them, with a label) can adopt a wish and post updates; mods move its status along. Rally takes no side:
// any listed official or candidate can adopt anything, the same way.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export const WISH_CATS: api.WishCat[] = ["academics", "housing", "food", "safety", "clubs", "getting around", "money", "other"];
export const statusTone = (s: api.WishStatus, c: ReturnType<typeof useColors>): [string, string] =>
  s === "done" ? [c.sage, c.sageInk] : s === "in progress" ? [c.blue, c.blueInk] : s === "adopted" ? [c.butter, c.butterInk] : s === "not happening" ? [c.soft, c.muted2] : [c.soft, c.ink];

export default function Wishlist() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const canMod = useCanModerate();
  const [sort, setSort] = useState<"top" | "new" | "adopted" | "done">("top");
  const [cat, setCat] = useState<api.WishCat | null>(null);
  const [posting, setPosting] = useState(false);
  const params = useLocalSearchParams<{ requests?: string }>();
  const [officials, setOfficials] = useState(params.requests === "1");
  const [asking, setAsking] = useState(false);
  const els = useQuery({ queryKey: ["schoolElections"], queryFn: api.schoolElections });
  const myReq = useQuery({ queryKey: ["myWishRequest"], queryFn: api.myWishRequest });
  const q = useQuery({ queryKey: ["wishes", sort], queryFn: () => api.wishes(sort) });
  const list = (q.data?.wishes ?? []).filter((w) => !cat || w.category === cat);
  const vote = async (w: api.Wish) => { try { await api.wishVote(w.id, !w.voted); qc.invalidateQueries({ queryKey: ["wishes"] }); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Screen title="campus wishlist" right={canMod ? <Pressable hitSlop={8} onPress={() => setOfficials(true)}><T size={13.5} weight="bold" color={c.roseInk}>who can adopt</T></Pressable> : undefined}>
      <T size={13.5} color={c.muted2}>what students want changed or added at school: dining, housing, getting around, anything. upvote what you agree with. officials and candidates can take one on, and you'll see what happens.</T>
      <T size={12} color={c.muted2}>an idea for the rally app itself? <T size={12} weight="bold" color={c.ink} onPress={() => router.push("/settings" as never)}>that's in settings</T></T>
      {/* elections coming up at this school: the race, the day, how many candidates have joined */}
      {(els.data ?? []).map((e) => (
        <View key={e.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.lg, backgroundColor: c.lav }}>
          <Icon name="poll" size={18} color={c.ink} />
          <View style={{ flex: 1 }}>
            <T size={15} weight="black" asis>{e.race} election · {new Date(e.day + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}</T>
            <T size={12.5} color={c.muted2}>{e.candidates ? `${e.candidates} ${e.candidates === 1 ? "candidate is" : "candidates are"} here. see what they took on` : "candidates can join and take wishes on"}</T>
          </View>
        </View>
      ))}
      <Button icon="plus" label="add a wish" onPress={() => setPosting(true)} />
      {!q.data?.me_label ? (
        <Pressable hitSlop={6} onPress={() => (myReq.data?.status === "pending" ? toast("a mod has your request") : setAsking(true))} style={{ alignSelf: "center" }}>
          <T size={13} weight="bold" color={c.muted2}>{myReq.data?.status === "pending" ? `asked to be listed as ${myReq.data.label} · waiting on a mod` : "running, or hold an office? ask to be listed"}</T>
        </Pressable>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
        {([["top", "most wanted"], ["new", "new"], ["adopted", "taken on"], ["done", "done"]] as const).map(([k, l]) => <Pressable key={k} onPress={() => setSort(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: sort === k ? c.ink : c.soft }}><T size={13} weight="bold" color={sort === k ? c.bg : c.ink}>{l}</T></Pressable>)}
        <View style={{ width: 1, backgroundColor: c.div, marginHorizontal: 4 }} />
        {WISH_CATS.map((k) => <Pressable key={k} onPress={() => setCat(cat === k ? null : k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", borderWidth: 1, borderColor: cat === k ? c.ink : c.div }}><T size={13} weight="bold">{k}</T></Pressable>)}
      </ScrollView>
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing here yet" sub="what would make this campus better? start the list" /> : list.map((w, i) => {
        const [bg, ink] = statusTone(w.status, c);
        return (
          <Pressable key={w.id} onPress={() => router.push(`/wish/${w.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Pressable accessibilityLabel={w.voted ? "Remove your upvote" : "Upvote"} onPress={() => vote(w)} hitSlop={6} style={{ width: 46, paddingVertical: 6, borderRadius: rad.md, alignItems: "center", gap: 1, backgroundColor: w.voted ? c.ink : c.soft }}>
              <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={w.voted ? c.bg : c.ink} stroke={2.8} /></View>
              <T size={15} weight="black" color={w.voted ? c.bg : c.ink}>{w.votes}</T>
            </Pressable>
            <View style={{ flex: 1, gap: 4 }}>
              <T size={15.5} weight="black" asis>{sort === "top" && !cat ? `${i + 1}. ` : ""}{w.title}</T>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center", backgroundColor: bg }}><T size={11.5} weight="black" color={ink}>{w.status}</T></View>
                <T size={12} color={c.muted2}>{w.category} · {ago(w.at)}{w.updates ? ` · ${w.updates} ${w.updates === 1 ? "update" : "updates"}` : ""}</T>
              </Row>
              {w.adopted_by.length ? <T size={12.5} weight="bold" asis lines={2}>taken on by {w.adopted_by.map((a) => `${a.full_name.split(" ")[0]} (${a.label})`).join(", ")}</T> : null}
            </View>
          </Pressable>
        );
      })}
      {posting ? <WishForm onClose={() => setPosting(false)} /> : null}
      {officials ? <Officials onClose={() => setOfficials(false)} /> : null}
      {asking ? <AskListed elections={els.data ?? []} onClose={() => setAsking(false)} onDone={() => myReq.refetch()} /> : null}
    </Screen>
  );
}

function WishForm({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cat, setCat] = useState<api.WishCat>("other");
  const [anon, setAnon] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="a wish for campus" sub="one thing you'd change or add at school (not the app)">
      <View style={{ gap: 12 }}>
        <Field label="the wish" value={title} onChangeText={setTitle} maxLength={100} placeholder="keep the library open 24 hours during finals" />
        <Field label="why (optional)" value={body} onChangeText={setBody} multiline maxLength={600} placeholder="what happens now, and what would be better" />
        <Row gap={6} style={{ flexWrap: "wrap" }}>{WISH_CATS.map((k) => <Pressable key={k} onPress={() => setCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: cat === k ? c.ink : c.soft }}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{k}</T></Pressable>)}</Row>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: anon }} onPress={() => setAnon(!anon)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: anon ? c.ink : c.line, backgroundColor: anon ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{anon ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <T size={14.5} weight="semi" style={{ flex: 1 }}>post without my name (mods can still see who posted)</T>
        </Pressable>
        <Button label="post it" loading={busy} onPress={async () => { if (title.trim().length < 4) return toast("say a bit more"); setBusy(true); try { const id = await api.wishPost(title, body, cat, anon); qc.invalidateQueries({ queryKey: ["wishes"] }); onClose(); router.push(`/wish/${id}` as never); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
      </View>
    </Sheet>
  );
}

/** Mods: who can adopt wishes, each with the label everyone sees ("running for Grand Marshal"). */
function Officials({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const list = useQuery({ queryKey: ["wishOfficials"], queryFn: api.wishOfficials });
  const [q, setQ] = useState("");
  const [label, setLabel] = useState("");
  const found = useQuery({ queryKey: ["findPeople", q], queryFn: () => api.findPeople(q), enabled: q.trim().length > 1 });
  const reqs = useQuery({ queryKey: ["wishRequests"], queryFn: api.wishOfficialRequests });
  const els = useQuery({ queryKey: ["schoolElections"], queryFn: api.schoolElections });
  const [race, setRace] = useState("");
  const [day, setDay] = useState("");
  const dayAt = readDay(day);
  const decide = async (id: string, ok: boolean) => { try { await api.wishOfficialDecide(id, ok); reqs.refetch(); list.refetch(); els.refetch(); toast(ok ? "listed" : "declined · they've been told"); } catch (e) { toast(friendlyError(e)); } };
  const add = async (id: string) => { if (!label.trim()) return toast("add their label first"); try { await api.wishOfficialSet(id, label, null); setQ(""); list.refetch(); toast("they can adopt wishes now"); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Sheet open onClose={onClose} title="wishlist · mods only" sub="check each candidate against the elections committee's list, and treat them all the same">
      <View style={{ gap: 10 }}>
        {(reqs.data ?? []).length ? <T size={15} weight="display">asking to be listed</T> : null}
        {(reqs.data ?? []).map((r) => (
          <View key={r.id} style={{ gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
            <Row gap={10}><Avatar name={r.full_name} path={r.avatar_path} id={r.id} size={32} /><View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{r.full_name}</T><T size={12.5} color={c.muted2} asis>{r.label}</T></View></Row>
            {r.note ? <T size={13} asis>"{r.note}"</T> : null}
            <Row gap={8}><View style={{ flex: 1 }}><Button kind="outline" label="decline" onPress={() => decide(r.id, false)} /></View><View style={{ flex: 1 }}><Button label="list them" onPress={() => decide(r.id, true)} /></View></Row>
          </View>
        ))}
        <T size={15} weight="display">elections</T>
        {(els.data ?? []).map((e) => (
          <Row key={e.id} gap={10}>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{e.race}</T><T size={12.5} color={c.muted2}>{new Date(e.day + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric" }).toLowerCase()} · {e.candidates} listed</T></View>
            <Pressable hitSlop={8} onPress={async () => { try { await api.electionDelete(e.id); els.refetch(); list.refetch(); } catch (x) { toast(friendlyError(x)); } }}><T size={13} weight="bold" color={c.roseInk}>remove</T></Pressable>
          </Row>
        ))}
        <Row gap={8}>
          <View style={{ flex: 1.4 }}><Field value={race} onChangeText={setRace} maxLength={40} placeholder="Grand Marshal" /></View>
          <View style={{ flex: 1 }}><Field value={day} onChangeText={setDay} maxLength={20} placeholder="march 12" autoCapitalize="none" /></View>
        </Row>
        {day.trim() ? <T size={12} color={dayAt ? c.muted2 : c.roseInk}>{dayAt ? `election day: ${dayAt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).toLowerCase()}` : "try march 12 or 3/12"}</T> : null}
        <Button kind="soft" label="add the election" disabled={race.trim().length < 2 || !dayAt} onPress={async () => { try { await api.electionSave(null, race, ymd(dayAt!)); setRace(""); setDay(""); els.refetch(); toast("added · candidates can ask to be listed now"); } catch (e) { toast(friendlyError(e)); } }} />
        <T size={15} weight="display">listed now</T>
        {(list.data ?? []).map((o) => (
          <Row key={o.id} gap={10}>
            <Avatar name={o.full_name} path={o.avatar_path} id={o.id} size={32} />
            <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{o.full_name}</T><T size={12.5} color={c.muted2} asis>{o.label}</T></View>
            <Pressable hitSlop={8} onPress={async () => { try { await api.wishOfficialSet(o.id, "", null); list.refetch(); } catch (e) { toast(friendlyError(e)); } }}><T size={13} weight="bold" color={c.roseInk}>remove</T></Pressable>
          </Row>
        ))}
        <Field label="label" value={label} onChangeText={setLabel} maxLength={40} placeholder="running for Grand Marshal" />
        <Field value={q} onChangeText={setQ} placeholder="find someone" />
        {(found.data ?? []).slice(0, 6).map((p) => (
          <Pressable key={p.id} onPress={() => add(p.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
            <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={30} /><T size={14.5} weight="bold" style={{ flex: 1 }} asis>{p.full_name}</T><T size={13} weight="bold" color={c.roseInk}>add</T>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/** "march 12", "mar 12", "3/12": the next one coming (this year, or next if it's passed). */
function readDay(t: string): Date | null {
  const x = t.trim().toLowerCase(); if (!x) return null;
  const now = new Date(), y = now.getFullYear();
  let d: Date | null = null;
  const m = x.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m) d = new Date(m[3] ? (Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3])) : y, Number(m[1]) - 1, Number(m[2]), 12);
  else { const p = new Date(`${x} ${/\d{4}/.test(x) ? "" : y} 12:00`); if (!isNaN(p.getTime())) d = p; }
  if (!d || isNaN(d.getTime())) return null;
  if (d.getTime() < now.getTime() - 864e5 && !/\d{4}|\/\d{2,4}$/.test(x)) d.setFullYear(d.getFullYear() + 1);
  return d;
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Asking to be listed: running in one of the school's elections, or already holding an office. A mod checks. */
function AskListed({ elections, onClose, onDone }: { elections: api.SchoolElection[]; onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [pick, setPick] = useState<string | null>(elections[0]?.id ?? null);
  const [office, setOffice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="ask to be listed" sub="once a mod checks, you can take wishes on and post updates to everyone who wants them">
      <View style={{ gap: 10 }}>
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {elections.map((e) => <Pressable key={e.id} onPress={() => setPick(e.id)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center", backgroundColor: pick === e.id ? c.ink : c.soft }}><T size={13} weight="bold" color={pick === e.id ? c.bg : c.ink}>running for {e.race}</T></Pressable>)}
          <Pressable onPress={() => setPick(null)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center", backgroundColor: pick === null ? c.ink : c.soft }}><T size={13} weight="bold" color={pick === null ? c.bg : c.ink}>i hold an office</T></Pressable>
        </Row>
        {pick === null ? <Field value={office} onChangeText={setOffice} maxLength={40} placeholder="which one? Union president" /> : null}
        <Field value={note} onChangeText={setNote} multiline maxLength={300} placeholder="anything that helps a mod check (optional)" />
        <Button label="send to the mods" loading={busy} onPress={async () => { setBusy(true); try { await api.wishOfficialRequest(pick, pick ? null : office, note); toast("sent · you'll hear back here"); onDone(); onClose(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
      </View>
    </Sheet>
  );
}
