import { pol } from "@/lib/frost";
import { chanName } from "@/lib/format";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { PhotoHero } from "@/components/PhotoHero";
import { Icon } from "@/components/Icon";
import { HomePicker } from "@/components/HomePicker";
import { Button, Card, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** Where you live: your hall's space (or off campus, by neighborhood), its channels, and the RA. */
export default function HomeSpace() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["homes"], queryFn: api.homes });
  const [picking, setPicking] = useState(false);
  const [find, setFind] = useState("");
  const [areaFor, setAreaFor] = useState<api.HomeRow | null>(null);
  const [raOpen, setRaOpen] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["homes"] }); qc.invalidateQueries({ queryKey: ["threads"] }); };
  const join = async (h: api.HomeRow | api.MyHome, area?: string | null) => {
    setBusy(true);
    try {
      await api.joinHome(h.id, area);
      setPicking(false); setAreaFor(null); refresh();
      toast(area && mine?.id === h.id ? `home area · ${area}` : `you're in ${h.name} · it resets may 15, your dms stay`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  if (q.isLoading) return <Screen title="where you live"><Loading /></Screen>;
  const mine = q.data?.mine ?? null;
  const all = q.data?.homes ?? [];
  const halls = all.filter((h) => h.kind === "hall" && h.id !== mine?.id && (!find.trim() || h.name.toLowerCase().includes(find.trim().toLowerCase())));
  const off = all.find((h) => h.kind === "off");
  const locked = mine?.can_switch_at && new Date(mine.can_switch_at) > new Date() ? mine.can_switch_at : null;

  const picker = (
    <View style={{ gap: 10 }}>
      <Field value={find} onChangeText={setFind} placeholder="search halls" autoCapitalize="none" />
      {halls.slice(0, find.trim() ? 30 : 40).map((h) => (
        <Pressable key={h.id} disabled={busy} onPress={() => join(h)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
          <Icon name="home" size={17} color={c.muted2} />
          <View style={{ flex: 1 }}>
            <T size={15.5} weight="bold" asis>{h.name}</T>
            <T size={12} color={c.muted2}>{[h.people ? `${h.people} here` : "nobody yet", h.ra ? "ra verified" : null].filter(Boolean).join(" · ")}</T>
          </View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>
      ))}
      {off && mine?.id !== off.id && (!find.trim() || "off campus".includes(find.trim().toLowerCase())) ? (
        <Pressable disabled={busy} onPress={() => setAreaFor(off)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: rad.md, ...pol(c, pressed ? c.warm : c.soft)})}>
          <Icon name="pin" size={17} color={c.muted2} />
          <View style={{ flex: 1 }}><T size={15.5} weight="bold">off campus</T><T size={12} color={c.muted2}>pick your neighborhood · {off.people} here</T></View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>
      ) : null}
      {!all.length ? <Empty title="no halls here yet" sub="we add each school's halls when it opens. tell us yours at hello@rallyu.app" /> : null}
    </View>
  );

  if (!mine) {
    return (
      <Screen hero={<PhotoHero photo="tree.jpg" title="where you live" sub="pick your hall · resets every may 15" />}>
        <HomePicker />
      </Screen>
    );
  }

  const sub = mine.kind === "off" ? `home · ${mine.area ?? "pick a neighborhood"}` : mine.i_am_ra ? "you're the ra · verified" : mine.ra ? `ra · ${mine.ra.full_name} · verified` : "no ra yet";
  const sendRA = async () => {
    if (!proof) return toast("add a screenshot first");
    setBusy(true);
    try { await api.requestRA(await uploadImage("verify", proof, "ra")); setRaOpen(false); setProof(null); refresh(); toast("sent · we'll check it and let you know"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen hero={<PhotoHero photo="tree.jpg" title="where you live" />}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: rad.md, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name={mine.kind === "off" ? "pin" : "home"} size={21} color={c.pinkInk} /></View>
        <View style={{ flex: 1 }}>
          <T size={17} weight="black" asis>{mine.kind === "off" ? "off campus" : mine.name}</T>
          <T size={12.5} color={mine.i_am_ra || mine.ra ? c.roseInk : c.muted2} asis>{sub}</T>
          <T size={12} color={c.muted2}>{mine.people} {mine.people === 1 ? "person" : "people"} · resets may 15</T>
        </View>
      </Card>
      <T size={13} weight="black" color={c.muted2}>channels</T>
      <View style={{ gap: 2 }}>
        {mine.channels.map((ch) => {
          const home = mine.kind === "off" && ch.name === mine.area;
          return (
            <Pressable key={ch.id} onPress={() => router.push(`/chat/${ch.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 48, paddingHorizontal: 12, borderRadius: rad.md, ...pol(c, pressed ? c.soft : "transparent")})}>
              <View style={{ width: 18, alignItems: "center" }}><Icon name={ch.ra_only ? "megaphone" : home ? "home" : "chat"} size={16} color={c.muted2} /></View>
              <T size={15.5} weight={ch.unread ? "black" : "regular"} asis={mine.kind === "off" && ch.name !== "general"} style={{ flex: 1 }}>{chanName(ch.name)}</T>
              {ch.ra_only ? <T size={12} color={c.muted2}>from your ra</T> : home ? <T size={12} color={c.muted2}>your area</T> : null}
              {ch.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /> : null}
            </Pressable>
          );
        })}
      </View>
      {mine.kind === "off" ? <Button kind="soft" label={mine.area ? "change your neighborhood" : "pick your neighborhood"} onPress={() => setPicking(true)} /> : null}
      {mine.kind === "hall" && !mine.i_am_ra && !mine.ra ? (
        mine.ra_pending ? (
          <Card style={{ gap: 4 }}><T size={15} weight="bold">checking your ra screenshot</T><T size={13} color={c.muted2}>we'll let you know when you're verified.</T></Card>
        ) : (
          <Card style={{ gap: 8 }}>
            <T size={15} weight="bold">are you the ra here?</T>
            <T size={13} color={c.muted2}>send a screenshot of your ra assignment and we'll verify you. ras post in announcements and get a badge.</T>
            <Button small kind="outline" label="verify as the ra" onPress={() => setRaOpen(true)} />
          </Card>
        )
      ) : null}
      <View style={{ gap: 8, marginTop: 6 }}>
        <T size={13} weight="black" color={c.muted2}>moved?</T>
        {locked ? <T size={13} color={c.muted2}>you can switch once a month · next on {day(locked)}</T> : null}
        <Button kind="outline" label="switch where you live" disabled={!!locked} onPress={() => { setFind(""); setPicking(true); }} />
        <T size={13} weight="bold" color={c.muted2} style={{ alignSelf: "center", marginTop: 4 }} onPress={async () => { try { await api.leaveHome(); refresh(); toast(`left ${mine.kind === "off" ? "off campus" : mine.name}`); } catch (e) { toast(friendlyError(e)); } }}>leave this space</T>
      </View>
      <Sheet open={picking} onClose={() => setPicking(false)} title="where do you live now?" sub="you can switch once a month"><HomePicker onDone={() => setPicking(false)} /></Sheet>
      <AreaSheet home={areaFor} onClose={() => setAreaFor(null)} onPick={(a) => areaFor && join(areaFor, a)} current={mine.kind === "off" ? mine.area : null} />
      <Sheet open={raOpen} onClose={() => setRaOpen(false)} title="verify as the ra" sub={mine.name}>
        <T size={13.5} color={c.muted2}>a screenshot of your ra assignment email or the housing portal works. only rally's team sees it.</T>
        <Pressable accessibilityLabel="Add a screenshot" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setProof(r.assets[0].uri); }} style={{ height: proof ? 220 : 64, borderRadius: rad.md, borderWidth: 1, borderStyle: proof ? "solid" : "dashed", borderColor: c.line, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          {proof ? <Image source={{ uri: proof }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <Row gap={8}><Icon name="upload" size={17} color={c.muted2} /><T size={14.5} weight="bold" color={c.muted2}>add a screenshot</T></Row>}
        </Pressable>
        <Button label="send for review" loading={busy} disabled={!proof} onPress={sendRA} />
      </Sheet>
    </Screen>
  );
}

function AreaSheet({ home, onClose, onPick, current }: { home: api.HomeRow | null; onClose: () => void; onPick: (area: string) => void; current?: string | null }) {
  const c = useColors();
  return (
    <Sheet open={!!home} onClose={onClose} title="your neighborhood" sub="it's your home channel. you can read the others too">
      {(home?.areas ?? []).map((a) => (
        <Pressable key={a} onPress={() => onPick(a)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
          <Icon name="pin" size={16} color={c.muted2} />
          <T size={15.5} weight="bold" asis style={{ flex: 1 }}>{a}</T>
          {current === a ? <Icon name="check" size={16} color={c.roseInk} /> : null}
        </Pressable>
      ))}
    </Sheet>
  );
}
