import { pol } from "@/lib/frost";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Field, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useMyOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** News for an org: ask for a news category, wait for a campus mod, then post news to the whole campus. */
export default function OrgNews() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orgs = useMyOrgs();
  const q = useQuery({ queryKey: ["newsStatus", id], queryFn: () => api.newsStatus(id), enabled: !!id });
  const [cat, setCat] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [head, setHead] = useState("");
  const [body, setBody] = useState("");
  const [sub, setSub] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = ((orgs.data ?? []) as any[]).find((m) => m.org.id === id);
  if (q.isLoading || orgs.isLoading) return <Screen title="news"><Loading /></Screen>;
  if (!mine || mine.role === "member") return <Screen title="news"><Empty quiet title="officers only" sub="ask an officer to give you a role" /></Screen>;
  const { org, cat: have, last } = q.data ?? { org: null, cat: null, last: null };
  const active = org?.status === "active";
  const waiting = !have && last?.status === "wait";
  const declined = !have && last?.status === "no";
  const steps: [string, "done" | "now" | "later"][] = [
    ["your org is approved", active ? "done" : "now"],
    ["ask for a news category", have || waiting || declined ? "done" : active ? "now" : "later"],
    ["a campus mod reviews it", have || declined ? "done" : waiting ? "now" : "later"],
    ["post news to the whole campus", have ? "now" : "later"],
  ];
  const send = async () => {
    setBusy(true);
    try { await api.requestNews(id, cat!, why.trim()); setWhy(""); setCat(null); await q.refetch(); toast("sent to campus mods · usually under a day"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const post = async () => {
    setBusy(true);
    try {
      const image_path = photo ? await uploadImage("media", photo, "news") : null;
      const pid = await api.postNews({ org_id: id, headline: head.trim(), body: body.trim(), sub: sub.trim(), image_path });
      qc.invalidateQueries({ queryKey: ["feed"] });
      toast(`posted to the feed as ${api.newsCatLabel(have)}`);
      router.replace(`/post/${pid}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen title="news">
      <T size={14} color={c.muted2} asis>news posts from {org?.name ?? "your org"} go to everyone at your school, not only your members.</T>
      <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 12 }}>
        {steps.map(([t, k], i) => (
          <Row key={t} gap={12} style={{ opacity: k === "later" ? 0.55 : 1 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: k === "done" ? c.ink : k === "now" ? c.pink : "transparent", borderWidth: 1, borderColor: k === "done" ? c.ink : k === "now" ? c.pink : c.line }}>
              {k === "done" ? <Icon name="check" size={13} color={c.bg} stroke={2.8} /> : <T size={12.5} weight="bold">{i + 1}</T>}
            </View>
            <T size={14.5} weight={k === "now" ? "bold" : "semi"} style={{ flex: 1 }}>{t}</T>
          </Row>
        ))}
      </View>

      {!active ? <T size={14} color={c.muted2}>your org is still waiting to be approved. once it is, come back here to ask for news access.</T> : have ? (
        <>
          <Row gap={8}><View style={{ paddingHorizontal: 9, height: 24, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.pink }}><T size={12} weight="bold" color={c.pinkInk}>{api.newsCatLabel(have)}</T></View><T size={12.5} color={c.muted2}>your posts carry this label</T></Row>
          <Pressable accessibilityLabel="Photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ height: photo ? 170 : 58, borderRadius: rad.md, overflow: "hidden", alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}>
            {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Row gap={8}><Icon name="camera" size={18} color={c.muted2} /><T size={13.5} weight="bold" color={c.muted2}>add a photo · optional</T></Row>}
          </Pressable>
          <Field value={head} onChangeText={setHead} placeholder="headline · e.g. we took first at regionals" maxLength={90} />
          <Field value={sub} onChangeText={setSub} placeholder="when or where · optional" maxLength={60} />
          <Field value={body} onChangeText={setBody} placeholder="the story · optional" maxLength={600} multiline />
          <Button label="post news" loading={busy} disabled={head.trim().length < 6} onPress={post} />
          <T size={12} color={c.muted2}>up to three news posts a day. campus mods can remove news access if it's misused.</T>
        </>
      ) : waiting ? (
        <>
          <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.soft, gap: 4 }}>
            <T size={15} weight="bold">waiting on a campus mod</T>
            <T size={13.5} color={c.muted2} asis>you asked for {api.newsCatLabel(last!.category)} {ago(last!.created_at)}. usually under a day. you'll get a notification either way.</T>
          </View>
          <Button kind="soft" label="withdraw the request" onPress={async () => { try { await api.cancelNewsRequest(id); await q.refetch(); toast("request withdrawn"); } catch (e) { toast(friendlyError(e)); } }} />
        </>
      ) : (
        <>
          {declined ? <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.soft, gap: 4 }}><T size={15} weight="bold">the last request was declined</T><T size={13.5} color={c.muted2} asis>{last?.note || "a campus mod reviewed it."} you can ask again a week after it was declined.</T></View> : null}
          <T size={13} weight="black" color={c.muted2}>what kind of news?</T>
          <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
            {api.NEWS_CATS.map(([k, label, about], i) => (
              <Pressable key={k} accessibilityState={{ selected: cat === k }} onPress={() => setCat(k)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: cat === k ? c.ink : c.line, alignItems: "center", justifyContent: "center" }}>{cat === k ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}</View>
                <View style={{ flex: 1 }}><T size={15} weight="bold">{label}</T><T size={12.5} color={c.muted2}>{about}</T></View>
              </Pressable>
            ))}
          </View>
          <Field value={why} onChangeText={setWhy} placeholder="what would you post, and how often?" maxLength={280} multiline />
          <Button label="send to campus mods" loading={busy} disabled={!cat || why.trim().length < 10} onPress={send} />
        </>
      )}
    </Screen>
  );
}
