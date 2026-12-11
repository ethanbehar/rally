import { pol } from "@/lib/frost";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Row, Screen, Segmented, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const CATS: [string, string][] = [["interest", "hobbies & fun"], ["pro", "professional"], ["culture", "culture & faith"], ["arts", "arts & media"], ["tech", "tech & making"], ["sports", "sports & rec"], ["service", "service"], ["greek", "greek life"], ["gov", "events & gov"]];

export default function NewOrg() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  // ?from=<group chat> turns that chat into a group: the chat becomes #general and its people the members
  const p = useLocalSearchParams<{ from?: string; name?: string; kind?: string }>();
  const [mode, setMode] = useState<"group" | "club">(p.from || p.kind === "group" ? "group" : "club");
  const [listed, setListed] = useState(false);
  const [about, setAbout] = useState("");
  const startGroup = async () => {
    setBusy(true);
    try {
      const id = await api.createGroup({ name: name.trim(), about: about.trim(), listed, fromChat: p.from ?? null });
      toast(p.from ? "your chat is a group now · #general is the old chat" : listed ? "your group is up and in the directory" : "your group is up · invite people from its page");
      qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["orgs"] });
      router.replace(`/org/${id}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const [name, setName] = useState(String(p.name ?? ""));
  const [tag, setTag] = useState("");
  const [cat, setCat] = useState("interest");
  const [join, setJoin] = useState<"open" | "request" | "invite">("open");
  const [logo, setLogo] = useState<string | null>(null);
  const [title, setTitle] = useState("president");
  const [busy, setBusy] = useState(false);
  const official = cat === "gov";
  // the Union may already list this club under a slightly different name: offer to take that page over
  const [typed, setTyped] = useState(name);
  useEffect(() => { const t = setTimeout(() => setTyped(name.trim()), 350); return () => clearTimeout(t); }, [name]);
  const matches = useQuery({ queryKey: ["listingMatches", typed], queryFn: () => api.listingMatches(typed), enabled: mode === "club" && typed.length >= 3 });
  const [claim, setClaim] = useState<api.ListingMatch | null>(null);
  const [notMine, setNotMine] = useState<string[]>([]);
  const offer = (matches.data ?? []).filter((m) => !notMine.includes(m.id) && m.id !== claim?.id);
  const existing = useQuery({ queryKey: ["existingMatches", typed], queryFn: () => api.existingMatches(typed), enabled: typed.length >= 3 });
  const [notThese, setNotThese] = useState("");
  const twin = (existing.data ?? []).some((m) => m.name.trim().toLowerCase() === typed.trim().toLowerCase());
  const already = twin || notThese !== typed ? (existing.data ?? []) : [];

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (!r.canceled) setLogo(r.assets[0].uri);
  };
  const qc = useQueryClient();
  const create = async () => {
    if (!me.data?.verified) { router.push("/verify?why=org"); return; }
    if (official && !logo) { toast("official orgs need a logo · add one at the top"); return; }
    setBusy(true);
    try {
      const path = logo ? await uploadImage("avatars", logo, "orgs") : null;
      const id = await api.createOrg({ name, tagline: tag, category: cat, kind: official ? "official" : cat === "greek" ? "greek" : "club", join, logo: path, title, claim: claim?.id ?? null });
      toast(claim ? `${claim.name} is yours now · it's in review, but members can join` : "your org is up · it's in review, but members can join");
      qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["orgs"] });
      router.replace(`/org/setup/${id}` as never);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  if (mode === "group") return (
    <Screen title={p.from ? "add channels" : "start a group"}>
      {!p.from ? <Segmented options={[["group", "a group"], ["club", "a registered club"]]} value={mode} onChange={setMode} /> : null}
      <T size={14} color={c.muted2}>{p.from ? "this chat becomes a group with channels, a board and events. everyone in the chat comes with it, and the chat itself becomes #general." : "anyone can start a group, no review needed: a study crew, a game server, a show you all watch. it gets channels, a board and events."}</T>
      <Field value={name} onChangeText={setName} placeholder="group name" maxLength={60} />
      <Field value={about} onChangeText={setAbout} placeholder="what's it for? · optional" maxLength={300} multiline />
      <T size={13} weight="bold" color={c.muted2}>who can find it</T>
      <Segmented options={[["private", "invite only"], ["listed", "in the directory"]]} value={listed ? "listed" : "private"} onChange={(v) => setListed(v === "listed")} />
      <T size={12.5} color={c.muted2}>{listed ? `anyone at your school can find and join it, and it gets a public page.` : "only people you invite can see it. you can list it later."}</T>
      <Button label={p.from ? "add channels" : "start the group"} onPress={startGroup} loading={busy} disabled={name.trim().length < 2} />
    </Screen>
  );
  return (
    <Screen title="start an org">
      <Segmented options={[["group", "a group"], ["club", "a registered club"]]} value={mode} onChange={setMode} />
      <T size={13.5} color={c.muted2}>registered clubs are reviewed before they're listed, usually within a day. they get the official tools: dues, sign-up sheets, elections and news.</T>
      <Row gap={14}>
        <Pressable onPress={pick} accessibilityLabel="Add a logo">
          <View>
            <Avatar name={name || "?"} uri={logo} size={76} square id="new-org" />
            <View style={{ position: "absolute", right: -5, bottom: -5, width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: c.bg, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View>
          </View>
        </Pressable>
        <View style={{ flex: 1 }}><Field value={name} onChangeText={setName} placeholder="org name" maxLength={60} /></View>
      </Row>
      {claim ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
          <Icon name="check" size={16} color={c.ink} stroke={2.6} />
          <View style={{ flex: 1 }}><T size={14} weight="bold">taking over the union's page for</T><T size={14} asis>{claim.name}</T></View>
          <T size={13} weight="bold" color={c.muted2} onPress={() => setClaim(null)}>undo</T>
        </View>
      ) : offer.length ? (
        <View style={{ gap: 8, padding: 12, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.line, borderStyle: "dashed" }}>
          <T size={14} weight="bold">is this your club?</T>
          <T size={12.5} color={c.muted2}>it's already on the union's list. claim it so its page, link and history come with you instead of starting over.</T>
          {offer.map((m) => (
            <Row key={m.id} gap={8}>
              <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{m.name}</T>{m.tagline ? <T size={12} color={c.muted2} asis lines={1}>{m.tagline}</T> : null}</View>
              <Pressable onPress={() => setNotMine((x) => [...x, m.id])} style={{ height: 32, paddingHorizontal: 10, justifyContent: "center" }}><T size={12.5} weight="bold" color={c.muted2}>no</T></Pressable>
              <Pressable onPress={() => { setClaim(m); if (m.category && CATS.some(([k]) => k === m.category)) setCat(m.category); }} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={12.5} weight="bold" color={c.bg}>yes, it's mine</T></Pressable>
            </Row>
          ))}
        </View>
      ) : null}
      {/* asked once, while you type, and easy to wave off: someone may already run this one */}
      {!claim && already.length ? (
        <View style={{ gap: 8, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
          <T size={14} weight="bold">{twin ? "there's already an org with this name" : "looking for one of these?"}</T>
          {already.map((m) => (
            <Row key={m.id} gap={8}>
              <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{m.name}</T>{m.tagline ? <T size={12} color={c.muted2} asis lines={1}>{m.tagline}</T> : null}</View>
              <Pressable onPress={() => router.replace(`/org/${m.id}` as never)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={12.5} weight="bold" color={c.bg}>open it</T></Pressable>
            </Row>
          ))}
          {twin ? <T size={12.5} color={c.muted2}>two orgs can't share a name at one school. join that one, or change yours a little.</T>
            : <Pressable hitSlop={8} onPress={() => setNotThese(typed)}><T size={12.5} weight="bold" color={c.muted2}>no, mine is different</T></Pressable>}
        </View>
      ) : null}
      {official && !logo ? <T size={12} weight="bold" color={c.roseInk}>official orgs need a logo so people recognize them</T> : null}
      <Field value={tag} onChangeText={setTag} placeholder="tagline · up to 40" maxLength={40} />
      <T size={13} weight="bold" color={c.muted2}>what kind</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {CATS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setCat(k)} style={{ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1, borderColor: cat === k ? c.ink : c.line, ...pol(c, cat === k ? c.ink : c.card)}}>
            <T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{l}</T>
          </Pressable>
        ))}
      </View>
      <T size={13} weight="bold" color={c.muted2}>who can join</T>
      <Segmented options={[["open", "anyone"], ["request", "request"], ["invite", "invite only"]]} value={join} onChange={setJoin} />
      <Field label="your role" value={title} onChangeText={(v) => setTitle(v.toLowerCase())} autoCapitalize="none" placeholder="e.g. president" />
      {!me.data?.verified ? <T size={12.5} color={c.muted2}>running an org needs the verified check · it takes about 30 seconds</T> : null}
      <Button label={me.data?.verified ? "create" : "get verified to create"} onPress={create} loading={busy} disabled={name.trim().length < 2} />
    </Screen>
  );
}
