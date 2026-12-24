// Part of the posting sheet (app/compose.tsx). Split out of one 1,500-line file on Dec 20.
import { dollars, taskFee } from "@/lib/taskFlow";
import { picked as pk } from "@/lib/frost";
import { rulesOk } from "@/components/RulesCheck";
import { showDone } from "@/components/DoneOverlay";
import { paymentsLive } from "@/lib/money";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Choice, FormCard, Hair, SecLabel, Slide, Label } from "@/components/compose/kit";
import { PayAmount } from "@/components/compose/TaskBits";
import { WhenField, type When } from "@/components/compose/When";
import { PlaceMap, type Spot } from "@/components/compose/PlaceMap";
import { WhereField, type WhereVal } from "@/components/compose/Where";
import { Icon } from "@/components/Icon";
import { Button, Sheet, T, useToast } from "@/components/ui";
import { useBalance, useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { nudge } from "@/lib/nudge";
import { currentSpot } from "@/lib/location";
import { paymentsAvailable, useStripe } from "@/lib/pay";
import { RIDE_WORDS } from "@/lib/pins";
import { CAMPUS_AT, spotFor } from "@/lib/places";
import { registerForPush } from "@/lib/push";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";
import { Audience, DUR_OPTS, HeadRow, HostMenu, NO_RING, TitleBox, afterPost, pickPhotos } from "./shared";
import type { FormProps } from "./shared";


// ---------- task ----------
export function TaskForm({ frame, report, restore }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const bal = useBalance();
  const [title, setTitle] = useState(restore?.kind === "task" ? restore.title : "");
  const [body, setBody] = useState(restore?.kind === "task" ? restore.body : "");
  const [when, setWhen] = useState<When>({ at: null });
  const [where, setWhere] = useState<WhereVal>({ place: "", dir: "" });
  const [dur, setDur] = useState<number | null>(30);
  const [pay, setPay] = useState(10);
  const [drop, setDrop] = useState<string | null>(null);   // null = not a pickup
  const [remote, setRemote] = useState(false);              // nothing to meet up for: no place, no map
  const [pinAt, setPinAt] = useState<Spot | null>(null);    // where the map's pin was left, once it's been moved
  const [hereAt, setHereAt] = useState<Spot | null>(null);
  useEffect(() => { currentSpot({ quiet: true }).then((s) => s && setHereAt(s)).catch(() => {}); }, []);
  useEffect(() => { setPinAt(null); }, [where.place]);      // a new place name re-centres the map
  // paying through rally needs Stripe's live key; until then a task is a trade ("pizza", "$10 cash"), except for admins
  const adminPay = useIsAdmin();
  const canPay = paymentsLive || !!adminPay.data;
  const [otherPicked, setOther] = useState(false);
  const other = otherPicked || !canPay;
  const [reward, setReward] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [src, setSrc] = useState<"card" | "balance">("card");
  const [mapOpen, setMapOpen] = useState(false);
  const [mapStart, setMapStart] = useState<Spot | null>(null);   // where the popup map opens (fixed while you drag)
  const [pinMoved, setPinMoved] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  // the card they used last time is kept, so posting holds the money on it in one tap with no card form
  const saved = useQuery({ queryKey: ["savedCard"], queryFn: api.savedCard, staleTime: 60_000, enabled: paymentsAvailable });
  const [otherCard, setOtherCard] = useState(false);
  const quick = src === "card" && !otherCard ? saved.data ?? null : null;
  const [busy, setBusy] = useState(false);
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  const placed = remote || where.place.trim().length >= 2;   // a task says where it is, or that it can be done from anywhere
  const ready = title.trim().length >= 3 && placed && (other ? reward.trim().length >= 2 : pay >= 5);
  const balance = (bal.data ?? 0) / 100;

  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (RIDE_WORDS.test(title + " " + body)) { toast("ride posts aren't allowed on rally"); return; }
    if (!other && src === "card" && !paymentsAvailable) { toast("paid tasks aren't switched on yet · try paying from your rally balance"); return; }
    const bad = await api.textProblem(title, body).catch(() => null);
    if (bad) { toast(bad); return; }
    setBusy(true);
    let created: api.Task | null = null;
    try {
      const here = await Promise.race([currentSpot({ quiet: true }).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      const photo_paths = await Promise.all(photos.map((p) => uploadImage("media", p, "tasks")));
      created = await api.postTask({
        title: title.trim(), details: body.trim() || undefined, kind: !remote && drop?.trim() ? "pickup" : "service", ...(!remote && drop?.trim() ? { from_name: where.place.trim() || undefined, to_name: drop.trim() } : {}), pay_cents: other ? 0 : pay * 100, reward_text: other ? reward.trim() : null,
        est_minutes: dur, long_term: false, tag, due_at: when.at ? when.at.toISOString() : undefined, when_hint: when.at ? null : when.hint ?? null,
        ...(remote ? {} : { lat: here?.lat, lng: here?.lng, ...(spotFor(where.place) ?? {}), ...(pinAt ?? {}) }),
        location_name: remote ? undefined : where.place.trim() || undefined, directions: where.dir.trim() || null, photo_paths, anywhere: remote,
      });
      if (!other) {
        if (src === "balance") await api.holdTaskFromBalance(created.id);
        else {
          // hold the money on the card now; it's charged only when they confirm
          const hold = await api.holdTaskPayment(created.id, quick?.id);
          if (!hold.held) {
          const init = await initPaymentSheet({ merchantDisplayName: "rally", paymentIntentClientSecret: hold.client_secret, customerId: hold.customer, customerEphemeralKeySecret: hold.ephemeral_key, applePay: { merchantCountryCode: "US" }, returnURL: "rally://stripe", ...({ customerSessionClientSecret: hold.customer_session } as object) });
          if (init.error) { await api.cancelTask(created.id).catch(() => {}); toast(init.error.message); return; }
          const res = await presentPaymentSheet();
          if (res.error) { await api.cancelTask(created.id).catch(() => {}); toast(res.error.code === "Canceled" ? "not posted" : res.error.message); return; }
          qc.invalidateQueries({ queryKey: ["savedCard"] });
          }
        }
      }
      registerForPush().catch(() => {});
      for (const k of ["activeTasks", "feed", "myWeek", "balance", "ledger"]) qc.invalidateQueries({ queryKey: [k] });
      report({ title: "", body: "" });
      showDone({ title: "your task is up", sub: other ? `for ${reward.trim()} · people nearby can claim it` : `$${pay} is held till it's done · people nearby can claim it`, action: { label: "see it", onPress: () => router.push(`/task/${created!.id}`) } });
      afterPost();
    } catch (e) {
      if (created) await api.cancelTask(created.id).catch(() => {});
      toast(friendlyError(e));
    } finally { setBusy(false); }
  };

  const [durOpen, setDurOpen] = useState(false);
  const PAYS = [5, 10, 20];
  // what kind of task, so people scrolling can tell at a glance (optional)
  const [tag, setTag] = useState<api.TaskTag | null>(null);
  const addPhotos = async () => { const got = await pickPhotos(6 - photos.length); if (got.length) setPhotos([...photos, ...got].slice(0, 6)); };
  const body_ = (
    <>
    {/* the same first row as every tab. a task is always from you and always goes to campus */}
    <HeadRow left={<HostMenu fixed />} right={<Audience label="campus" />} />
    <FormCard>
      <TitleBox id="rl-task-details" title={title} setTitle={setTitle} body={body} setBody={setBody} ask="what do you need done?" detailsPh="add details · what to bring, anything tricky"
        media={{ uri: null, onPick: addPhotos, label: "photo" }} />
    </FormCard>
    {/* one row to say what kind of task it is. optional; tap again to clear */}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -14, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }}>
      {api.TASK_TAGS.map((k) => <Choice key={k} label={k} on={tag === k} onPress={() => setTag(tag === k ? null : k)} />)}
    </ScrollView>
    {/* what it's worth: the usual amounts as one-tap picks, "other" for anything else, or a trade */}
    {other ? (
      <FormCard>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 }}>
          <Icon name="heart" size={17} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What you'll give" value={reward} onChangeText={(v) => setReward(v.slice(0, 18))} placeholder="you'll give · pizza, a coffee, a ride" placeholderTextColor={c.ph}
            style={[{ flex: 1, height: 48, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }, NO_RING]} />
          {canPay ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOther(false)}><T size={13} weight="semi" color={c.muted2}>pay instead</T></Pressable> : null}
        </View>
      </FormCard>
    ) : (
      <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: c.div, paddingTop: 10, paddingHorizontal: 12 }}>
        {/* the amount itself, underlined: tap it and type. three usual amounts beside it as one-tap picks. it was
            four chips plus "other", which then opened a second box (Dec 21) */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 2, borderBottomColor: c.ink, paddingBottom: 1 }}>
            <T size={24} weight="display" color={c.ink} asis>$</T>
            <TextInput maxFontSizeMultiplier={1.2} accessibilityLabel="How much the task pays, in dollars" value={pay ? String(pay) : ""} onChangeText={(v) => setPay(Math.min(500, parseInt(v.replace(/\D/g, "") || "0", 10)))} keyboardType="number-pad" placeholder="0" placeholderTextColor={c.ph} selectTextOnFocus
              style={[{ width: 62, height: 38, paddingLeft: 2, fontSize: 24, fontFamily: fonts.displayBold, color: c.ink }, NO_RING]} />
          </View>
          <View style={{ width: 4 }} />
          {PAYS.map((v) => <Choice key={v} label={`$${v}`} on={pay === v} onPress={() => setPay(v)} />)}
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOther(true)}><T size={13} weight="semi" color={c.muted2}>or trade</T></Pressable>
        </View>
        {pay > 0 && pay < 5 ? <T size={12.5} weight="bold" color={c.roseInk} style={{ paddingHorizontal: 4 }}>$5 is the least a task can pay</T> : null}
        {/* the whole total before they pay: what the task pays plus the service fee */}
        {pay >= 5 ? <T size={13} color={c.muted2} style={{ paddingHorizontal: 4 }}>{dollars(pay * 100)} task + {dollars(taskFee(pay * 100))} fee = <T size={13} weight="bold" asis>{dollars(pay * 100 + taskFee(pay * 100))}</T>{"\n"}held on your card, charged when it's done</T> : null}
      </View>
    )}
    <FormCard>
      <WhenField value={when} onChange={setWhen} rough />
      <Hair />
      {/* how long comes before where (Dec 22) */}
      {/* how long: one line; "change" opens the choices */}
      <Pressable accessibilityRole="button" onPress={() => setDurOpen(!durOpen)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 14 }}>
        <Icon name="clock" size={16} color={c.muted2} />
        <T size={15.5} weight="semi" style={{ flex: 1 }}>about {DUR_OPTS.find(([k]) => Number(k) === dur)?.[1] ?? `${dur} min`}</T>
        <T size={13.5} weight="bold" color={c.roseInk}>{durOpen ? "done" : "change"}</T>
      </Pressable>
      {durOpen ? <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}><Slide height={36} options={DUR_OPTS} value={String(DUR_OPTS.some(([k]) => Number(k) === dur) ? dur : 60) as string} onChange={(k) => setDur(Number(k))} /></View> : null}
      <Hair />
      {remote ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="globe" size={16} color={c.muted2} /><T size={15} weight="body" style={{ flex: 1 }}>from anywhere · no place needed</T>
          <Pressable accessibilityLabel="Add a place" hitSlop={10} onPress={() => setRemote(false)}><T size={13} weight="bold" color={c.roseInk}>add a place</T></Pressable>
        </View>
      ) : (
          <WhereField value={where} onChange={setWhere} hint="add a location" dirLabel="+ room or exact spot (private)" dirHint="room 214, side door · only whoever takes it sees this" note="everyone sees the building. the room and the pin are only for whoever takes it" />
      )}
      {pinMoved && !remote ? (
        <Pressable accessibilityRole="button" onPress={() => { setMapStart(pinAt ?? spotFor(where.place) ?? hereAt ?? CAMPUS_AT); setMapOpen(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 16, opacity: pressed ? 0.8 : 1 })}>
          <Icon name="map" size={16} color={c.muted2} /><T size={14.5} style={{ flex: 1 }}>pin dropped · change it</T><Icon name="chevron" size={12} color={c.muted} />
        </Pressable>
      ) : null}
      {/* a pickup has two ends: where to get it (above) and where it goes */}
      {remote || drop === null ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="send" size={15} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Drop off at" value={drop} onChangeText={(t) => setDrop(t.slice(0, 48))} placeholder="drop off at · e.g. Barton Hall" placeholderTextColor={c.ph} autoFocus
            style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <Pressable accessibilityLabel="Remove the drop-off" hitSlop={10} onPress={() => setDrop(null)}><Icon name="close" size={13} color={c.muted} /></Pressable>
        </View>
      )}
    </FormCard>
    <Sheet open={mapOpen} onClose={() => setMapOpen(false)} title="the exact spot" sub="drag the map under the pin · only whoever takes it sees this">
              <PlaceMap start={mapStart ?? CAMPUS_AT} onMove={(p) => { setPinAt(p); }} color="#f6dcae" label={where.place.trim() || (hereAt ? "where you are now" : undefined)} height={320} />
              <Button label="done" onPress={() => { setPinMoved(true); setMapOpen(false); }} />
    </Sheet>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {/* the camera sits in the tool row under the words now, as on the other forms; this chip only counts what you added */}
      {photos.length ? <Choice icon="camera" label={`${photos.length} photo${photos.length > 1 ? "s" : ""} · add more`} on onPress={addPhotos} /> : null}
      {!remote && drop === null ? <Choice icon="send" label="a drop-off" onPress={() => setDrop("")} /> : null}
      {!remote && !pinMoved ? <Choice icon="map" label="pin on the map" onPress={() => { setMapStart(pinAt ?? spotFor(where.place) ?? hereAt ?? CAMPUS_AT); setMapOpen(true); }} /> : null}
      {!remote ? <Choice icon="globe" label="from anywhere" onPress={() => { setRemote(true); setDrop(null); }} /> : null}
    </View>
          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 2, paddingBottom: 2 }}>
              {photos.map((p, i) => (
                <Pressable key={p} accessibilityLabel="Remove photo" onPress={() => setPhotos(photos.filter((_, k) => k !== i))}>
                  <Image source={{ uri: p }} style={{ width: 56, height: 56, borderRadius: rad.md }} contentFit="cover" />
                  <View style={{ position: "absolute", right: -4, top: -4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></View>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
    {other ? null : (
      <FormCard>
          {/* how you pay: the one thing that used to hide behind "more options", so it's just here */}
          {other ? null : (
            <Pressable accessibilityRole="button" onPress={() => setPayOpen(true)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, marginHorizontal: 16 }}>
              <View style={{ flex: 1, gap: 1 }}><Label icon="bank">how you pay</Label><T size={11} weight="body" color={c.muted} style={{ marginLeft: 26 }}>held until it's done</T></View>
              <T size={13} weight="semi" asis>{src === "balance" ? `rally balance · $${balance.toFixed(0)}` : quick ? api.cardName(quick) : saved.data ? "a different card" : "card or apple pay"}</T>
              <Icon name="chevron" size={12} color={c.muted} />
            </Pressable>
          )}
      </FormCard>
    )}
          {other ? null : (
            <Sheet open={payOpen} onClose={() => setPayOpen(false)} title="how you pay" sub={`$${pay} is held now and only charged once it's done`}>
              {[
                ...(saved.data ? [{ k: "saved", label: api.cardName(saved.data), sub: "your saved card", icon: "idcard" as const, on: src === "card" && !otherCard, go: () => { setSrc("card"); setOtherCard(false); } }] : []),
                { k: "card", label: saved.data ? "a different card" : "card or apple pay", sub: "you'll enter it when you post", icon: "idcard" as const, on: src === "card" && (otherCard || !saved.data), go: () => { setSrc("card"); setOtherCard(!!saved.data); } },
                { k: "balance", label: "rally balance", sub: balance >= pay + taskFee(pay * 100) / 100 ? `$${balance.toFixed(2)} available` : `$${balance.toFixed(2)} · not enough for $${pay}`, icon: "bank" as const, on: src === "balance", off: balance < pay + taskFee(pay * 100) / 100, go: () => setSrc("balance") },
              ].map((o) => (
                <Pressable key={o.k} accessibilityRole="radio" accessibilityState={{ checked: o.on, disabled: !!o.off }} disabled={!!o.off} onPress={() => { o.go(); setPayOpen(false); }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 14, borderRadius: rad.md, ...pk(c, !!o.on), opacity: o.off ? 0.45 : pressed ? 0.85 : 1 })}>
                  <Icon name={o.icon} size={18} color={o.on ? c.bg : c.ink} />
                  <View style={{ flex: 1 }}><T size={15} weight="semi" color={o.on ? c.bg : c.ink} asis>{o.label}</T><T size={12.5} color={o.on ? c.bg : c.muted2} style={o.on ? { opacity: 0.8 } : undefined}>{o.sub}</T></View>
                  {o.on ? <Icon name="check" size={16} color={c.bg} stroke={2.6} /> : null}
                </Pressable>
              ))}
            </Sheet>
          )}
    </>
  );
  return <>{frame(body_, { onBlocked: () => (title.trim().length < 3 ? nudge("title") : !placed ? nudge("where") : other ? toast("say what you'll give") : undefined), label: title.trim().length >= 3 && !placed ? "add where it is" : !ready ? "post task" : other ? `post task · ${reward.trim()}` : `post task · $${pay}`, ready, busy, note: title.trim().length >= 3 && !placed ? "type the building, or tap from anywhere" : ready && !other ? (src === "balance" ? `$${pay} from your rally balance · held until it's done` : quick ? `holds $${pay} on ${api.cardName(quick)} · charged only when it's done` : undefined) : undefined, onPost: post, scheduled: !!when.at, onSchedule: () => setWhen(when.at ? { at: null } : { at: new Date(Math.ceil((Date.now() + 36e5) / 9e5) * 9e5) }) })}</>;
}
