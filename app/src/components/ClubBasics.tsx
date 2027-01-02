// A club's picture, name, line and short name, in its dashboard's settings. The page editor changes the same ones; this is the plain way,
// and each is live as soon as it's typed.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PickBox } from "@/components/PickBox";
import { Avatar, Field, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { CLUB_CATS } from "@/lib/clubCats";
import { setShorts, shortOf } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export function useClubPicture(id: string) {
  const qc = useQueryClient(), toast = useToast(), [busy, setBusy] = useState(false);
  const change = async () => {
    const uri = await pickPhoto([1, 1]); if (!uri) return; setBusy(true);
    try { await api.orgTopSave(id, { logo_path: await uploadImage("avatars", uri, "orgs") }); await Promise.all([qc.invalidateQueries({ queryKey: ["org", id] }), qc.invalidateQueries({ queryKey: ["myOrgs"] })]); toast("logo changed"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return { busy, change };
}
export function ClubBasics({ o, owner }: { o: api.Org; owner: boolean }) {
  const c = useColors(), qc = useQueryClient(), toast = useToast(), pic = useClubPicture(o.id);
  const first = { name: o.name, tagline: o.tagline ?? "", short_name: shortOf(o.name) ?? "" }, [v, setV] = useState(first), [had, setHad] = useState(first), [cat, setCat] = useState(o.category);
  const again = () => Promise.all([qc.invalidateQueries({ queryKey: ["org", o.id] }), qc.invalidateQueries({ queryKey: ["myOrgs"] }), qc.invalidateQueries({ queryKey: ["orgShorts"] })]);
  const save = async (k: keyof typeof v) => {
    const x = v[k].trim(); if (x === had[k]) return; if (k === "name" && x.length < 2) { setV({ ...v, name: had.name }); return; }
    try { if (k === "tagline") await api.updateOrgPage(o.id, x, o.about ?? "", o.page as api.OrgPage); else await api.orgTopSave(o.id, { [k]: x }); if (k === "short_name") setShorts(await api.orgShorts()); setHad({ ...had, [k]: x }); await again(); toast("saved"); }
    catch (e) { setV({ ...v, [k]: had[k] }); toast(friendlyError(e)); }
  };
  const field = (k: keyof typeof v, label: string, max: number, ph?: string) => <Field label={label} value={v[k]} onChangeText={(x: string) => setV({ ...v, [k]: x })} onBlur={() => { void save(k); }} maxLength={max} placeholder={ph} />;
  return (
    <View style={{ gap: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Change the logo" disabled={pic.busy} onPress={() => { void pic.change(); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, opacity: pressed ? 0.8 : 1 })}>
        <View><Avatar name={o.name} path={o.logo_path} id={o.id} size={72} square bg={o.color} /><View style={{ position: "absolute", right: -5, bottom: -5, width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View></View>
        <T size={15.5} weight="bold">{pic.busy ? "saving…" : "change logo"}</T>
      </Pressable>
      {owner ? field("name", "name", 60) : null}
      {field("tagline", "slogan", 40, "casual and tournament chess")}
      {field("short_name", "short name, if people use one", 8, "UPAC")}
      <View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>kind of club</T><PickBox options={CLUB_CATS} value={cat} onChange={(k) => { setCat(k); api.orgTopSave(o.id, { category: k }).then(again).catch((e) => { setCat(o.category); toast(friendlyError(e)); }); }} /></View>
    </View>
  );
}
