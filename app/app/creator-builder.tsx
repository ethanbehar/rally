import { useWide } from "@/lib/wide";
// creator pages (the rally team only): build a DJ's, band's or photographer's page before they have an account, then
// send them a private one-time claim link. The page is private until they claim it. Same idea as club pages.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useContext, useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PagePeople } from "@/components/PagePeople";
import { PickButton } from "@/components/PickButton";
import { Avatar, Button, Embedded, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { PickBox } from "@/components/PickBox";
import { HELP_KINDS, isHelp, MAKER_KINDS, nameLabel } from "@/lib/bookKinds";
import { useIsAdmin } from "@/hooks/data";
import * as claims from "@/lib/api/claims";
import { creatorKindLabel, type CreatorKind } from "@/lib/api/creators";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const STATE: Record<claims.ClaimState, string> = { unclaimed: "not claimed", sent: "link sent", claimed: "claimed" };
const short = (d: string) => new Date(d).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();

export default function CreatorBuilder({ only }: { /** just one kind (each has its own place in admin) */ only?: "make" | "help" }) {
  const c = useColors(), bare = useContext(Embedded);
  const toast = useToast();
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const schools = useQuery({ queryKey: ["claimSchools"], queryFn: claims.claimSchools, staleTime: 600_000, enabled: !!admin.data });
  const [school, setSchool] = useState("");
  const [find, setFind] = useState("");
  useEffect(() => { if (!school && schools.data?.length) setSchool((schools.data.find((s) => s.short_name === "RPI") ?? schools.data[0]).id); }, [schools.data, school]);
  const q = useQuery({ queryKey: ["adminCreators", school, find.trim().toLowerCase()], queryFn: () => claims.adminCreators(school, find.trim(), null), enabled: !!school && !!admin.data });
  const [openId, setOpenId] = useState<string | null>(null);
  const [f, setF] = useState<{ name: string; kind: CreatorKind } | null>(null);
  const [busy, setBusy] = useState("");
  const wide = useWide();
  const [side, setSide] = useState<"make" | "help">(only ?? "make");   // people you follow for what they make, and people you go to for a job
  const list = (q.data ?? []).filter((x) => isHelp(x.kind) === (side === "help"));
  const one = list.find((x) => x.id === openId) ?? null;
  const run = async (key: string, fn: () => Promise<unknown>, said?: string) => { setBusy(key); try { await fn(); await qc.invalidateQueries({ queryKey: ["adminCreators"] }); if (said) toast(said); } catch (err) { toast(friendlyError(err)); } finally { setBusy(""); } };
  const copy = async (code: string) => { try { await Clipboard.setStringAsync(claims.claimUrl(code)); toast("link copied"); } catch { toast("link made · press copy"); } };
  const sure = (msg: string) => (Platform.OS === "web" ? window.confirm(msg) : true);

  if (admin.isLoading) return <Screen title="creators and services"><Loading /></Screen>;
  if (!admin.data) return <Screen title="creators and services"><Empty title="the rally team only" /></Screen>;
  const edit = (id: string) => { setOpenId(null); router.push(`/booking-edit?id=${id}&school=${school}` as never); };
  const see = (id: string) => { setOpenId(null); router.push(`/booking-edit?id=${id}&school=${school}&view=1` as never); };
  const save = () => run("make", async () => { if (!f) return; const id = await claims.adminCreatorSave(null, school, { name: f.name, kind: f.kind }); setF(null); edit(id); }, "page made · only the claim link shows it");
  // inside the admin page its button sits with the other choices; on its own it's in the header
  const make = () => setF({ name: "", kind: side === "help" ? "hair" : "dj" }), what = side === "help" ? "New service page" : "New creator page";
  const plus = wide ? <Button small icon="plus" label={side === "help" ? "new service page" : "new creator page"} onPress={make} /> : <Pressable accessibilityLabel={what} hitSlop={8} onPress={make} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={22} color={c.ink} stroke={2.4} /></Pressable>;
  return (
    <Screen title="creators and services" right={bare ? undefined : plus}>
      <Row gap={8}><View style={{ flex: 1 }}>{only ? null : <Segmented options={[["make", "creators"], ["help", "services"]]} value={side} onChange={setSide} />}</View><PickButton label="school" icon="cap" options={(schools.data ?? []).map((s) => [s.id, s.short_name] as const)} value={school} onChange={setSchool} />{bare ? plus : null}</Row>
      {list.length > 6 || find ? <Field value={find} onChangeText={setFind} placeholder="find someone" returnKeyType="search" /> : null}
      {q.isLoading ? <Loading /> : !list.length ? <Empty quiet title={side === "help" ? "no service pages yet" : "no creator pages yet"} action={side === "help" ? "new service page" : "new creator page"} onAction={() => setF({ name: "", kind: side === "help" ? "hair" : "dj" })} /> : (
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {list.map((o, i) => (
            <Pressable key={o.id} accessibilityRole="button" onPress={() => setOpenId(o.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <Avatar name={o.name} path={o.photo_path} size={38} />
              <View style={{ flex: 1, minWidth: 0, ...(wide ? { flexDirection: "row", alignItems: "center", gap: 10 } : null) }}>
                <T size={15} weight="bold" asis lines={1}>{o.name}</T>
                <T size={wide ? 14 : 12.5} asis lines={1} color={o.state === "sent" ? c.roseInk : c.muted2}>{creatorKindLabel(o.kind)} · {o.state === "claimed" ? `claimed${o.owner?.at ? ` · ${short(o.owner.at)}` : ""}` : o.state === "sent" ? `link sent · until ${short(o.link!.expires_at)}` : "not claimed"}</T>
              </View>
              {wide ? (
                <Row gap={6}>
                  {o.state === "claimed" ? <Button small kind="soft" label="open" onPress={() => router.push(`/c/${o.handle}` as never)} /> : <>
                    <Button small kind="soft" icon="link" label={o.link ? "copy link" : "make link"} loading={busy === "l" + o.id} onPress={() => (o.link ? void copy(o.link.code) : void run("l" + o.id, async () => { const l = await claims.adminCreatorLink(o.id); await copy(l.code); }))} />
                    <Button small kind="soft" label="open" onPress={() => see(o.id)} />
                  </>}
                </Row>
              ) : <Icon name="chevron" size={13} color={c.muted} />}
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
                    <T size={12.5} color={c.muted2}>until {short(one.link.expires_at)}</T>
                    <Row gap={8} style={{ flexWrap: "wrap" }}>
                      <Button small label="copy link" icon="link" onPress={() => copy(one.link!.code)} />
                      <Button small kind="soft" label="preview" onPress={() => { setOpenId(null); router.push(`/claim/${one.link!.code}` as never); }} />
                      <Button small kind="soft" label="revoke" loading={busy === "revoke"} onPress={() => run("revoke", () => claims.adminCreatorRevoke(one.id), "link revoked")} />
                    </Row>
                  </View>
                ) : null}
                <PagePeople kind="creator" id={one.id} />
                <Button label={one.link ? "make a new link" : "make claim link"} kind={one.link ? "soft" : "ink"} loading={busy === "link"} onPress={() => run("link", async () => { const l = await claims.adminCreatorLink(one.id); await copy(l.code); })} />
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <Button small kind="soft" label="open page" onPress={() => see(one.id)} />
                  <Button small kind="outline" label="delete" loading={busy === "remove"} onPress={() => { if (sure(`delete ${one.name}'s page and its link?`)) run("remove", async () => { await claims.adminCreatorRemove(one.id); setOpenId(null); }, "deleted"); }} />
                </Row>
                <T size={12.5} color={c.muted2}>private: only someone with the link can see it until they claim it</T>
              </>
            )}
          </View>
        ) : null}
      </Sheet>

      <Sheet open={!!f} onClose={() => setF(null)} title={side === "help" ? "new service page" : "new creator page"} footer={<Button label="make the page" disabled={!f || f.name.trim().length < 2} loading={busy === "make"} onPress={save} />}>
        {f ? (
          <View style={{ gap: 12 }}>
            <Field label={nameLabel(f.kind)} value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder={side === "help" ? "cuts by sam" : "dj maya"} maxLength={60} />
            <PickBox options={side === "help" ? HELP_KINDS : MAKER_KINDS} value={f.kind} onChange={(k) => setF({ ...f, kind: k })} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
