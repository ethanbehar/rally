// Everything about you in one place, split by who can see it: what's on your profile, and what stays with you
// (or your school). Replaces the old "edit profile" popup, the separate name popup and the where-you-live page.
import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { igHandle } from "@/components/Instagram";
import { MapView, Marker } from "@/components/Map";
import { HometownField, MAJORS, SuggestField } from "@/components/Suggest";
import { Avatar, BANNERS, Button, Field, Loading, Row, Screen, T, useToast, Toggle as Switch } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { shortName } from "@/lib/names";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export const INTERESTS = ["music", "film", "gaming", "climbing", "running", "lifting", "hiking", "skiing", "soccer", "basketball", "hockey", "cooking", "coffee", "art", "photography", "coding", "robotics", "startups", "research", "reading", "theater", "dance", "volunteering", "board games"];
const YEARS = () => { const y = new Date().getFullYear(); return [y - 1, y, y + 1, y + 2, y + 3, y + 4]; };
// roughly where each off-campus area is, so they can be picked off a map. an area that isn't here still shows as a chip
const AREA_AT: Record<string, [number, number]> = {
  "15th St": [42.7318, -73.6745], "College Ave": [42.7262, -73.6768], "Burdett Ave": [42.734, -73.666], "Sage Ave": [42.7302, -73.6812],
  "Hoosick St": [42.7395, -73.673], "Downtown Troy": [42.731, -73.6905], "Lansingburgh": [42.778, -73.673],
};

// pronouns: pick any that fit. stored the way people write them ("she/her", "she/they", "ask me")
const PRO = ["he", "she", "they"] as const;
const proParse = (v: string) => (/ask/i.test(v) ? ["ask me"] : PRO.filter((k) => new RegExp(`\\b${k}\\b`, "i").test(v)));
const proText = (ks: string[]) => {
  if (ks.includes("ask me")) return "ask me";
  const on = PRO.filter((k) => ks.includes(k));
  if (!on.length) return "";
  if (on.length === 1) return { he: "he/him", she: "she/her", they: "they/them" }[on[0]];
  return on.join("/");
};

function Head({ title, sub }: { title: string; sub: string }) {
  const c = useColors();
  return <View style={{ gap: 2, marginTop: 10 }}><T size={19} weight="display">{title}</T><T size={12.5} color={c.muted2}>{sub}</T></View>;
}

export default function Account() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const homes = useQuery({ queryKey: ["homes"], queryFn: api.homes });
  const likes = useQuery({ queryKey: ["myInterests"], queryFn: () => api.myInterests(true) });
  const [d, setD] = useState<Record<string, string>>({});
  const [pro, setPro] = useState<string[]>([]);
  const [ints, setInts] = useState<string[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<"" | "avatar" | "banner">("");
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [homeOpen, setHomeOpen] = useState(false);
  const [offCampus, setOffCampus] = useState(false);
  const [hallQ, setHallQ] = useState("");
  // what you've typed is filled in once, when your profile first arrives. it is never refilled after that, so
  // changing your photo half-way through doesn't throw away the rest of what you were editing
  const filled = useRef(false);
  useEffect(() => {
    const p = me.data; if (!p || filled.current) return;
    filled.current = true;
    setD({ bio: p.bio ?? "", major: p.major ?? "", hometown: p.hometown ?? "", instagram: (p as any).instagram ?? "" });
    setPro(proParse(p.pronouns ?? "")); setInts(p.interests ?? []); setYear(p.class_year ?? null); setAlt(p.personal_email ?? ""); setNameDraft(p.full_name);
  }, [me.data]);
  if (!me.data) return <Screen title="you"><Loading /></Screen>;
  const p = me.data;
  const refresh = () => qc.invalidateQueries({ queryKey: ["me"] });
  const daysLeft = p.name_changed_at ? Math.ceil((new Date(p.name_changed_at).getTime() + 60 * 864e5 - Date.now()) / 864e5) : 0;
  const mine = homes.data?.mine ?? null;
  const all = homes.data?.homes ?? [];
  const off = all.find((h) => h.kind === "off");
  const halls = all.filter((h) => h.kind === "hall" && h.name.toLowerCase().includes(hallQ.trim().toLowerCase()));
  const locked = mine?.can_switch_at && new Date(mine.can_switch_at) > new Date() ? new Date(mine.can_switch_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase() : null;
  const dirty = d.bio !== (p.bio ?? "") || d.major !== (p.major ?? "") || d.hometown !== (p.hometown ?? "") || d.instagram !== ((p as any).instagram ?? "")
    || proText(pro) !== (proText(proParse(p.pronouns ?? ""))) || ints.join() !== (p.interests ?? []).join() || year !== (p.class_year ?? null) || alt.trim().toLowerCase() !== (p.personal_email ?? "");

  const photo = async (kind: "avatar" | "banner") => {
    try {
      const uri = await pickPhoto(kind === "avatar" ? [1, 1] : [16, 9]);
      if (!uri) return;
      setPhotoBusy(kind);
      await api.updateMe(kind === "avatar" ? { avatar_path: await uploadImage("avatars", uri) } : { banner_path: await uploadImage("media", uri, "banners") });
      await refresh(); toast(kind === "avatar" ? "photo updated" : "banner updated");
    } catch (e) { toast(friendlyError(e)); } finally { setPhotoBusy(""); }
  };
  const saveAll = async () => {
    if ((d.instagram ?? "").trim() && !igHandle(d.instagram)) { toast("that doesn't look like an instagram handle"); return; }
    const mail = alt.trim().toLowerCase();
    if (mail && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail)) { toast("that personal email doesn't look right"); return; }
    if (/\.edu$/i.test(mail)) { toast("use a personal email · your school one shuts off"); return; }
    setBusy(true);
    try {
      await api.updateMe({ bio: d.bio || null, major: d.major || null, pronouns: proText(pro) || null, hometown: d.hometown || null, instagram: igHandle(d.instagram), interests: ints, ...(year ? { class_year: year } : {}), personal_email: mail || null } as never);
      await refresh(); toast("saved");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const joinHome = async (id: string, area?: string | null, label?: string) => {
    setBusy(true);
    try { await api.joinHome(id, area); await Promise.all([homes.refetch(), qc.invalidateQueries({ queryKey: ["threads"] })]); setHomeOpen(false); setHallQ(""); toast(`you're in ${label ?? "your new space"}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const box = { borderRadius: 18, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 12 } as const;
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card } as const);
  const guessed = (likes.data?.categories ?? []).map((k) => k.name).filter((n) => !ints.includes(n)).slice(0, 8);

  return (
    <Screen title="you">
      {/* the banner with your photo on it, the way it looks on your profile. each has its own camera */}
      <View style={{ marginTop: -4 }}>
        <Pressable accessibilityLabel="Change your banner photo" onPress={() => photo("banner")} style={{ height: 112, borderRadius: 18, overflow: "hidden", backgroundColor: c.soft }}>
          <Image source={publicUrl("media", p.banner_path) ? { uri: publicUrl("media", p.banner_path)! } : BANNERS.profile} style={{ flex: 1 }} contentFit="cover" />
          <View style={{ position: "absolute", right: 10, bottom: 10, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: "rgba(30,20,15,0.55)", flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="camera" size={13} color="#fffdf6" /><T size={12} weight="bold" color="#fffdf6">{photoBusy === "banner" ? "saving…" : "banner"}</T>
          </View>
        </Pressable>
        <Pressable accessibilityLabel="Change your photo" onPress={() => photo("avatar")} style={{ alignSelf: "flex-start", marginLeft: 14, marginTop: -44 }}>
          <View style={{ borderRadius: 48, borderWidth: 4, borderColor: c.bg, opacity: photoBusy === "avatar" ? 0.5 : 1 }}><Avatar name={p.full_name} path={p.avatar_path} size={84} /></View>
          <View style={{ position: "absolute", right: 0, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: c.ink, borderWidth: 3, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={13} color={c.bg} /></View>
        </Pressable>
        {p.avatar_path ? <Pressable hitSlop={8} onPress={async () => { try { await api.updateMe({ avatar_path: null }); await refresh(); toast("photo removed · showing your initials"); } catch (e) { toast(friendlyError(e)); } }} style={{ position: "absolute", left: 116, bottom: 6 }}><T size={12.5} weight="bold" color={c.muted2}>remove photo</T></Pressable> : null}
      </View>

      <Head title="on your profile" sub="students at your school can see these" />
      <View style={box}>
        {/* your name: locked until you ask to change it, because changing it has rules */}
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>name</T>
          {nameOpen ? (
            <>
              <Field value={nameDraft} onChangeText={setNameDraft} placeholder="first and last name" autoCapitalize="words" maxLength={60} autoFocus />
              <T size={12} color={c.muted2}>{p.verified ? "you can change it once every 60 days. changing it takes your verified check away until you scan your id again." : "you can change it once every 60 days."}</T>
              <Row gap={8}>
                <View style={{ flex: 1 }}><Button kind="outline" label="cancel" onPress={() => { setNameOpen(false); setNameDraft(p.full_name); }} /></View>
                <View style={{ flex: 1 }}><Button label="change name" loading={busy} disabled={nameDraft.trim() === p.full_name || nameDraft.trim().length < 3} onPress={async () => { setBusy(true); try { await api.setName(nameDraft); await refresh(); setNameOpen(false); toast(p.verified ? "name updated · scan your id to get the check back" : "name updated"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /></View>
              </Row>
            </>
          ) : (
            <Pressable accessibilityLabel="Change your name" disabled={daysLeft > 0} onPress={() => setNameOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.soft }}>
              <Icon name="lock" size={14} color={c.muted2} />
              <T size={16} weight="semi" asis style={{ flex: 1 }}>{p.full_name}</T>
              <T size={12.5} weight="bold" color={c.muted2}>{daysLeft > 0 ? `locked ${daysLeft}d` : "change"}</T>
            </Pressable>
          )}
          <T size={12} color={c.muted2} asis>friends see {p.full_name}. everyone else sees {shortName(p.full_name)}.</T>
        </View>
        <Field label="bio" value={d.bio ?? ""} onChangeText={(v) => setD({ ...d, bio: v })} multiline maxLength={150} placeholder="a line about you" />
        <SuggestField label="major" value={d.major ?? ""} onChange={(v) => setD({ ...d, major: v.slice(0, 60) })} options={MAJORS} placeholder="start typing · e.g. business analytics" />
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>class year</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {YEARS().map((y) => <Pressable key={y} accessibilityState={{ selected: year === y }} onPress={() => setYear(y)} style={chip(year === y)}><T size={13.5} weight="bold" color={year === y ? c.bg : c.ink}>'{String(y).slice(2)}</T></Pressable>)}
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>pronouns · pick any that fit</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[...PRO, "ask me"].map((k) => {
              const on = pro.includes(k);
              return <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPro(k === "ask me" ? (on ? [] : ["ask me"]) : on ? pro.filter((x) => x !== k) : [...pro.filter((x) => x !== "ask me"), k])} style={chip(on)}><T size={13.5} weight="bold" color={on ? c.bg : c.ink}>{k}</T></Pressable>;
            })}
          </View>
          {proText(pro) ? <T size={12} color={c.muted2}>shows as {proText(pro)}</T> : null}
        </View>
        <HometownField value={d.hometown ?? ""} onChange={(v) => setD({ ...d, hometown: v })} />
        <Field label="instagram" value={d.instagram ?? ""} onChangeText={(v) => setD({ ...d, instagram: v })} autoCapitalize="none" autoCorrect={false} placeholder="@yourhandle" maxLength={40} />
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>interests · up to 8</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {INTERESTS.map((x) => {
              const on = ints.includes(x);
              return <Pressable key={x} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { if (!on && ints.length >= 8) { toast("that's 8 · take one off first"); return; } setInts(on ? ints.filter((i) => i !== x) : [...ints, x]); }} style={[chip(on), { borderRadius: 17 }]}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{x}</T></Pressable>;
            })}
          </View>
          {/* what the app has worked out for itself sits right under what you picked: one place for "what you like" */}
          {guessed.length || likes.data?.terms.length ? (
            <View style={{ padding: 12, borderRadius: 14, backgroundColor: c.soft, gap: 6 }}>
              <Row gap={6}><Icon name="lock" size={12} color={c.muted2} /><T size={12.5} weight="bold" color={c.muted2}>rally also thinks you like · only you see this</T></Row>
              {guessed.length ? <T size={13.5} asis>{guessed.join(" · ")}</T> : null}
              {likes.data?.terms.length ? <T size={12.5} color={c.muted2} asis>you've searched for: {likes.data.terms.map((t) => t.q).join(", ")}</T> : null}
              <T size={12} color={c.muted2}>worked out from the orgs you're in, events you save and what you search. it decides what shows first for you. it's never shown to anyone or sold.</T>
            </View>
          ) : null}
        </View>
      </View>

      <Head title="only you" sub="never on your profile" />
      <View style={box}>
        {/* where you live */}
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>where you live</T>
          {!homeOpen ? (
            <Pressable onPress={() => { if (locked) { toast(`you can switch once a month · next on ${locked}`); return; } setOffCampus(mine?.kind === "off"); setHomeOpen(true); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: c.div }}>
              <Icon name="home" size={16} color={c.muted2} />
              <T size={16} weight="semi" asis style={{ flex: 1 }} color={mine ? c.ink : c.muted2}>{mine ? (mine.kind === "off" ? "off campus" + (mine.area ? " · " + mine.area : "") : mine.name) : "add your hall, or off campus"}</T>
              <T size={12.5} weight="bold" color={c.muted2}>{locked ? `locked until ${locked}` : mine ? "change" : "add"}</T>
            </Pressable>
          ) : (
            <View style={{ gap: 10 }}>
              <Row style={{ minHeight: 40 }}>
                <T size={15} weight="bold" style={{ flex: 1 }}>i live off campus</T>
                <Switch accessibilityLabel="I live off campus" value={offCampus} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={setOffCampus} />
              </Row>
              {offCampus ? (off ? (
                <>
                  {off.areas.some((a) => AREA_AT[a]) ? (
                    <View style={{ height: 230, borderRadius: 16, overflow: "hidden", backgroundColor: c.soft }}>
                      <MapView style={{ flex: 1 }} initialRegion={{ latitude: 42.7335, longitude: -73.678, latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
                        {off.areas.filter((a) => AREA_AT[a]).map((a) => (
                          <Marker key={a} coordinate={{ latitude: AREA_AT[a][0], longitude: AREA_AT[a][1] }} onPress={() => joinHome(off.id, a, a)}>
                            <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", backgroundColor: mine?.area === a ? "#4E4440" : "#fffdf6", shadowColor: "#140e0a", shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><T size={12.5} weight="black" color={mine?.area === a ? "#fffdf6" : "#4E4440"} asis>{a}</T></View>
                          </Marker>
                        ))}
                      </MapView>
                    </View>
                  ) : null}
                  <T size={12} color={c.muted2}>drag the map and tap your area, or pick it here</T>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {off.areas.map((a) => <Pressable key={a} disabled={busy} onPress={() => joinHome(off.id, a, a)} style={chip(mine?.kind === "off" && mine.area === a)}><T size={13.5} weight="bold" asis color={mine?.kind === "off" && mine.area === a ? c.bg : c.ink}>{a}</T></Pressable>)}
                  </View>
                </>
              ) : <T size={13} color={c.muted2}>off-campus areas aren't set up for your school yet. tell us yours at hello@rallyu.app</T>) : (
                <>
                  <Field value={hallQ} onChangeText={setHallQ} placeholder="type your hall" autoCapitalize="none" autoCorrect={false} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {(hallQ.trim() ? halls : halls.slice(0, 8)).slice(0, 14).map((h) => <Pressable key={h.id} disabled={busy} onPress={() => joinHome(h.id, null, h.name)} style={chip(mine?.id === h.id)}><T size={13.5} weight="bold" asis color={mine?.id === h.id ? c.bg : c.ink}>{h.name}</T></Pressable>)}
                    {hallQ.trim() && !halls.length ? <T size={13} color={c.muted2}>no hall by that name</T> : null}
                  </View>
                </>
              )}
              <Row gap={14}>
                <T size={12.5} weight="bold" color={c.muted2} onPress={() => setHomeOpen(false)}>never mind</T>
                {mine ? <T size={12.5} weight="bold" color={c.danger} onPress={async () => { try { await api.leaveHome(); await homes.refetch(); setHomeOpen(false); toast("removed"); } catch (e) { toast(friendlyError(e)); } }}>remove where i live</T> : null}
              </Row>
            </View>
          )}
          <T size={12} color={c.muted2}>only the people who live there see you in its group. you can switch once a month.</T>
          {mine ? <T size={12.5} weight="bold" color={c.roseInk} onPress={() => router.push("/home-space")}>open your {mine.kind === "off" ? "area's" : "hall's"} space ›</T> : null}
        </View>

        <View style={{ height: 1, backgroundColor: c.div }} />
        {/* the verified check */}
        <Pressable onPress={() => router.push("/verify")} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: p.verified ? c.blue : c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={17} color={c.ink} stroke={2.6} /></View>
          <View style={{ flex: 1 }}><T size={15} weight="bold">{p.verified ? "you're verified" : "get the verified check"}</T><T size={12.5} color={c.muted2}>{p.verified ? "the check shows next to your name. it's needed to cash out." : "your id and a selfie, about 30 seconds. needed to cash out."}</T></View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>

        <View style={{ height: 1, backgroundColor: c.div }} />
        <View style={{ gap: 6 }}>
          <Field label="personal email · for after you graduate" value={alt} onChangeText={setAlt} placeholder="you@gmail.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={120} />
          <T size={12} color={c.muted2} asis>you sign in with {(p as any).school_email ?? "your school email"}, which your school shuts off after graduation. this one keeps your account, and is only ever used to sign you in.</T>
        </View>
      </View>

      <Button label={dirty ? "save" : "saved"} loading={busy && !nameOpen} disabled={!dirty} onPress={saveAll} />
      <Pressable onPress={() => router.push(`/u/${p.id}`)} style={{ alignSelf: "center", paddingVertical: 6 }}><T size={13} weight="bold" color={c.muted2}>see your profile as others do</T></Pressable>
    </Screen>
  );
}
