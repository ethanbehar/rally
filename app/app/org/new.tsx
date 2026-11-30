import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Row, Screen, Segmented, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const CATS: [string, string][] = [["interest", "hobbies & fun"], ["pro", "professional"], ["culture", "culture & faith"], ["arts", "arts & media"], ["tech", "tech & making"], ["sports", "sports & rec"], ["service", "service"], ["greek", "greek life"], ["gov", "events & gov"]];

export default function NewOrg() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [cat, setCat] = useState("interest");
  const [join, setJoin] = useState<"open" | "request" | "invite">("open");
  const [logo, setLogo] = useState<string | null>(null);
  const [title, setTitle] = useState("president");
  const [busy, setBusy] = useState(false);
  const official = cat === "gov";

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (!r.canceled) setLogo(r.assets[0].uri);
  };
  const create = async () => {
    if (!me.data?.verified) { router.push("/verify?why=org"); return; }
    if (official && !logo) { toast("official orgs need a logo · add one at the top"); return; }
    setBusy(true);
    try {
      const path = logo ? await uploadImage("avatars", logo, "orgs") : null;
      const id = await api.createOrg({ name, tagline: tag, category: cat, kind: official ? "official" : cat === "greek" ? "greek" : "club", join, logo: path, title });
      toast("your org is up · it's in review, but members can join");
      router.replace(`/org/${id}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen title="start an org">
      <Row gap={14}>
        <Pressable onPress={pick} accessibilityLabel="Add a logo">
          <View>
            <Avatar name={name || "?"} uri={logo} size={76} square />
            <View style={{ position: "absolute", right: -5, bottom: -5, width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: c.bg, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View>
          </View>
        </Pressable>
        <View style={{ flex: 1 }}><Field value={name} onChangeText={setName} placeholder="org name" maxLength={60} /></View>
      </Row>
      {official && !logo ? <T size={12} weight="bold" color={c.roseInk}>official orgs need a logo so people recognize them</T> : null}
      <Field value={tag} onChangeText={setTag} placeholder="tagline · up to 40" maxLength={40} />
      <T size={13} weight="bold" color={c.muted2}>what kind</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {CATS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setCat(k)} style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", borderWidth: 1, borderColor: cat === k ? c.ink : c.line, backgroundColor: cat === k ? c.ink : c.card }}>
            <T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{l}</T>
          </Pressable>
        ))}
      </View>
      <T size={13} weight="bold" color={c.muted2}>who can join</T>
      <Segmented options={[["open", "anyone"], ["request", "request"], ["invite", "invite only"]]} value={join} onChange={setJoin} />
      <Field value={title} onChangeText={setTitle} placeholder="your role · e.g. president" />
      {!me.data?.verified ? <T size={12.5} color={c.muted2}>running an org needs the verified check · it takes about 30 seconds</T> : null}
      <Button label={me.data?.verified ? "create" : "get verified to create"} onPress={create} loading={busy} disabled={name.trim().length < 2} />
    </Screen>
  );
}
