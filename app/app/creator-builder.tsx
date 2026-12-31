// creator pages (the rally team only): build a DJ's, band's or photographer's page before they have an account, then
// send them a private one-time claim link. The page is private until they claim it. Same idea as club pages.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as claims from "@/lib/api/claims";
import { CREATOR_KINDS, creatorKindLabel, type CreatorKind, type CreatorMedia } from "@/lib/api/creators";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { mediaUrl } from "./c/[handle]";

const STATE: Record<claims.ClaimState, string> = { unclaimed: "not claimed", sent: "link sent", claimed: "claimed" };
const short = (d: string) => new Date(d).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
const NEW = { name: "", kind: "dj" as CreatorKind, handle: "", bio: "", price: "", area: "", photo: null as string | null, media: [] as CreatorMedia[], link: "" };
/** a photo just picked on this phone, not yet uploaded */
const local = (s: string) => /^(file|blob|data|content|ph):/.test(s);

function Chips<K extends string>({ options, value, onChange }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
      {options.map(([k, l]) => (
        <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: value === k }} onPress={() => onChange(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: value === k ? c.ink : c.soft }}>
          <T size={13.5} weight="bold" color={value === k ? c.bg : c.ink} asis>{l}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function CreatorBuilder() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const schools = useQuery({ queryKey: ["claimSchools"], queryFn: claims.claimSchools, staleTime: 600_000, enabled: !!admin.data });
  const [school, setSchool] = useState("");
  const [find, setFind] = useState("");
  useEffect(() => { if (!school && schools.data?.length) setSchool((schools.data.find((s) => s.short_name === "RPI") ?? schools.data[0]).id); }, [schools.data, school]);
  const q = useQuery({ queryKey: ["adminCreators", school, find.trim().toLowerCase()], queryFn: () => claims.adminCreators(school, find.trim(), null), enabled: !!school && !!admin.data });
  const [openId, setOpenId] = useState<string | null>(null);
  const [f, setF] = useState<(typeof NEW & { id: string | null }) | null>(null);
  const [busy, setBusy] = useState("");
  const list = q.data ?? [];
  const one = list.find((x) => x.id === openId) ?? null;
  const run = async (key: string, fn: () => Promise<unknown>, said?: string) => { setBusy(key); try { await fn(); await qc.invalidateQueries({ queryKey: ["adminCreators"] }); if (said) toast(said); } catch (err) { toast(friendlyError(err)); } finally { setBusy(""); } };
  const copy = async (code: string) => { try { await Clipboard.setStringAsync(claims.claimUrl(code)); toast("link copied"); } catch { toast("link made · press copy"); } };
  const sure = (msg: string) => (Platform.OS === "web" ? window.confirm(msg) : true);

  if (admin.isLoading) return <Screen title="creator pages"><Loading /></Screen>;
  if (!admin.data) return <Screen title="creator pages"><Empty title="the rally team only" /></Screen>;
  const save = () => run("make", async () => {
    if (!f) return;
    const photo = f.photo && local(f.photo) ? await uploadImage("avatars", f.photo, "creators") : f.photo;
    const media: CreatorMedia[] = [];
    for (const m of f.media) media.push(m.kind === "photo" && local(m.path) ? { ...m, path: await uploadImage("media", m.path, "creators") } : m);
    const link = f.link.trim();
    if (link) media.push({ kind: "audio", path: /^https?:\/\//i.test(link) ? link : `https://${link}` });
    const id = await claims.adminCreatorSave(f.id, school, { name: f.name, kind: f.kind, handle: f.handle, bio: f.bio, price: f.price, area: f.area, photo_path: photo ?? "", media });
    setF(null); setOpenId(id);
  }, f?.id ? "saved" : "page made · only the claim link shows it");
  return (
    <Screen title="creator pages" right={<Pressable accessibilityLabel="New creator page" hitSlop={8} onPress={() => setF({ ...NEW, id: null })}><Icon name="plus" size={22} color={c.ink} stroke={2.4} /></Pressable>}>
      <Chips options={(schools.data ?? []).map((s) => [s.id, s.short_name] as const)} value={school} onChange={setSchool} />
      {list.length > 6 || find ? <Field value={find} onChangeText={setFind} placeholder="find a creator" returnKeyType="search" /> : null}
      {q.isLoading ? <Loading /> : !list.length ? <Empty quiet title="no creator pages yet" action="new creator page" onAction={() => setF({ ...NEW, id: null })} /> : (
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {list.map((o, i) => (
            <Pressable key={o.id} accessibilityRole="button" onPress={() => setOpenId(o.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <Avatar name={o.name} path={o.photo_path} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" asis lines={1}>{o.name}</T>
                <T size={12.5} asis lines={1} color={o.state === "sent" ? c.roseInk : c.muted2}>{creatorKindLabel(o.kind)} · {o.state === "claimed" ? `claimed${o.owner?.at ? ` · ${short(o.owner.at)}` : ""}` : o.state === "sent" ? `link sent · until ${short(o.link!.expires_at)}` : "not claimed"}</T>
              </View>
              <Icon name="chevron" size={13} color={c.muted} />
            </Pressable>
          ))}
        </View>
      )}

      <Sheet open={!!one && !f} onClose={() => setOpenId(null)} title={one?.name ?? ""} sub={one ? `${creatorKindLabel(one.kind)} · ${STATE[one.state]}` : undefined}>
        {one ? (
          <View style={{ gap: 14 }}>
            {one.state === "claimed" ? (
              <>
                <View style={{ gap: 2 }}>
                  <T size={15.5} weight="bold" asis>{one.owner?.full_name ?? ""}</T>
                  <T size={13} color={c.muted2} asis>{[one.owner?.email, one.owner?.at ? `claimed ${short(one.owner.at)}` : null].filter(Boolean).join(" · ")}</T>
                </View>
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <Button small kind="soft" label="open page" onPress={() => { setOpenId(null); router.push(`/c/${one.handle}` as never); }} />
                  <Button small kind="outline" label="wrong person" loading={busy === "undo"} onPress={() => { if (sure(`take ${one.name} back from ${one.owner?.full_name ?? "them"}? their changes are lost and the shows they posted are cancelled.`)) run("undo", () => claims.adminCreatorUndo(one.id), "waiting to be claimed again"); }} />
                </Row>
              </>
            ) : (
              <>
                {one.link ? (
                  <View style={{ gap: 8, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
                    <T size={13.5} weight="bold" asis>{claims.claimUrl(one.link.code)}</T>
                    <T size={12.5} color={c.muted2}>works once · until {short(one.link.expires_at)}</T>
                    <Row gap={8} style={{ flexWrap: "wrap" }}>
                      <Button small label="copy link" icon="link" onPress={() => copy(one.link!.code)} />
                      <Button small kind="soft" label="preview" onPress={() => { setOpenId(null); router.push(`/claim/${one.link!.code}` as never); }} />
                      <Button small kind="soft" label="revoke" loading={busy === "revoke"} onPress={() => run("revoke", () => claims.adminCreatorRevoke(one.id), "link revoked")} />
                    </Row>
                  </View>
                ) : null}
                <Button label={one.link ? "make a new link" : "make claim link"} kind={one.link ? "soft" : "ink"} loading={busy === "link"} onPress={() => run("link", async () => { const l = await claims.adminCreatorLink(one.id); await copy(l.code); })} />
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <Button small kind="soft" icon="edit" label="edit page" onPress={() => setF({ id: one.id, name: one.name, kind: one.kind, handle: one.handle, bio: one.bio ?? "", price: one.price ?? "", area: one.area ?? "", photo: one.photo_path, media: one.media, link: "" })} />
                  <Button small kind="outline" label="delete" loading={busy === "remove"} onPress={() => { if (sure(`delete ${one.name}'s page and its link?`)) run("remove", async () => { await claims.adminCreatorRemove(one.id); setOpenId(null); }, "deleted"); }} />
                </Row>
                <T size={12.5} color={c.muted2}>private: only someone with the link can see it until they claim it</T>
              </>
            )}
          </View>
        ) : null}
      </Sheet>

      <Sheet open={!!f} onClose={() => setF(null)} title={f?.id ? "edit page" : "new creator page"} footer={<Button label={f?.id ? "save" : "make the page"} disabled={!f || f.name.trim().length < 2} loading={busy === "make"} onPress={save} />}>
        {f ? (
          <View style={{ gap: 12 }}>
            <Row gap={12}>
              <Pressable accessibilityLabel="Photo" onPress={async () => { try { const uri = await pickPhoto([1, 1]); if (uri) setF({ ...f, photo: uri }); } catch (err) { toast(friendlyError(err)); } }}>
                {f.photo && local(f.photo) ? <Avatar name={f.name || "?"} uri={f.photo} size={56} /> : <Avatar name={f.name || "?"} path={f.photo} size={56} />}
              </Pressable>
              <View style={{ flex: 1 }}><Field label={f.kind === "band" ? "band name" : f.kind === "dj" ? "stage name" : "name"} value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="dj maya" maxLength={60} /></View>
            </Row>
            <Chips options={CREATOR_KINDS} value={f.kind} onChange={(k) => setF({ ...f, kind: k })} />
            <Field label="bio" value={f.bio} onChangeText={(v) => setF({ ...f, bio: v })} placeholder="formals, house shows and club nights" multiline style={{ minHeight: 72 }} maxLength={200} />
            <Row gap={10}>
              <View style={{ flex: 1 }}><Field label="price range" value={f.price} onChangeText={(v) => setF({ ...f, price: v })} placeholder="$150–300" maxLength={40} /></View>
              <View style={{ flex: 1 }}><Field label="where" value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="Albany + Troy" maxLength={60} /></View>
            </Row>
            <Field label="handle" value={f.handle} onChangeText={(v) => setF({ ...f, handle: v.toLowerCase() })} placeholder="made from the name" maxLength={24} autoCapitalize="none" autoCorrect={false} />
            <View style={{ gap: 6 }}>
              <T size={12} weight="black" color={c.muted2}>photos and tracks · {f.media.length} of 6</T>
              <Row gap={8} style={{ flexWrap: "wrap" }}>
                {f.media.map((m, i) => (
                  <View key={m.path + i} style={{ width: 72, height: 72, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
                    {m.kind === "photo" ? <Image source={{ uri: local(m.path) ? m.path : mediaUrl(m.path) }} style={{ width: 72, height: 72 }} contentFit="cover" /> : <Icon name={m.kind === "audio" ? "music" : "film"} size={20} color={c.ink} />}
                    <Pressable accessibilityLabel="Remove" hitSlop={6} onPress={() => setF({ ...f, media: f.media.filter((_, n) => n !== i) })} style={{ position: "absolute", top: 3, right: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(30,20,15,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color="#fff" stroke={3} /></Pressable>
                  </View>
                ))}
                {f.media.length < 6 ? <Button small kind="soft" icon="image" label="photo" onPress={async () => { try { const uri = await pickPhoto(null); if (uri) setF({ ...f, media: [...f.media, { kind: "photo", path: uri }] }); } catch (err) { toast(friendlyError(err)); } }} /> : null}
              </Row>
              {f.media.length < 6 ? <Field value={f.link} onChangeText={(v) => setF({ ...f, link: v })} placeholder="soundcloud or spotify link" autoCapitalize="none" autoCorrect={false} keyboardType="url" /> : null}
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
