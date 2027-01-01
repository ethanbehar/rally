// club pages (the rally team only): build a club's page at any campus before anyone from the club has an account,
// then make a private one-time claim link and send it to the real officer. Shows where every club's claim stands:
// unclaimed, link sent, or claimed (by whom, when), and lets you revoke a link or take an owner off.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ProofLine } from "@/components/ProofLine";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as claims from "@/lib/api/claims";
import { when } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const CATS: [string, string][] = [["interest", "hobbies & fun"], ["pro", "professional"], ["culture", "culture & faith"], ["arts", "arts & media"], ["tech", "tech & making"], ["sports", "sports & rec"], ["service", "service"], ["greek", "greek life"], ["gov", "events & gov"]];
const STATE: Record<claims.ClaimState, string> = { unclaimed: "unclaimed", sent: "link sent", claimed: "claimed" };
const HOURS: [number, string][] = [[12, "noon"], [15, "3pm"], [17, "5pm"], [18, "6pm"], [19, "7pm"], [20, "8pm"], [21, "9pm"]];
const short = (d: string) => new Date(d).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();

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

export default function ClubBuilder() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const schools = useQuery({ queryKey: ["claimSchools"], queryFn: claims.claimSchools, staleTime: 600_000, enabled: !!admin.data });
  const [school, setSchool] = useState("");
  const [state, setState] = useState<"all" | claims.ClaimState>("all");
  const [find, setFind] = useState("");
  useEffect(() => { if (!school && schools.data?.length) setSchool((schools.data.find((s) => s.short_name === "RPI") ?? schools.data[0]).id); }, [schools.data, school]);
  const q = useQuery({ queryKey: ["adminClubs", school, find.trim().toLowerCase(), state], queryFn: () => claims.adminClubs(school, find.trim(), state === "all" ? null : state), enabled: !!school && !!admin.data });
  const [one, setOne] = useState<claims.AdminClub | null>(null);
  const [make, setMake] = useState(false);
  const [ev, setEv] = useState(false);
  const [f, setF] = useState({ name: "", tagline: "", about: "", category: "interest", logo: null as string | null });
  const [e, setE] = useState({ title: "", place: "", days: 7, hour: 19 });
  const [busy, setBusy] = useState("");
  const again = () => qc.invalidateQueries({ queryKey: ["adminClubs"] });
  // keep the open sheet in step with the list after a change
  useEffect(() => { if (one && q.data) { const n = q.data.find((x) => x.id === one.id); if (n && n !== one) setOne(n); } }, [q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (key: string, fn: () => Promise<unknown>, said?: string) => { setBusy(key); try { await fn(); if (said) toast(said); again(); } catch (err) { toast(friendlyError(err)); } finally { setBusy(""); } };
  // a phone can refuse to copy once it has waited on the network: the link is still made, and its copy button is right there
  const copy = async (code: string) => { try { await Clipboard.setStringAsync(claims.claimUrl(code)); toast("link copied"); } catch { toast("link made · press copy"); } };
  const asks = useQuery({ queryKey: ["clubAsks"], queryFn: claims.adminClubAsks, enabled: !!admin.data });
  const yes = (a: claims.ClubAsk) => run("yes" + a.id, async () => {
    const r = await claims.adminClubAskYes(a.id);
    await qc.invalidateQueries({ queryKey: ["clubAsks"] });
    if (r.sent) { toast(`link emailed to ${r.email}`); return; }
    const text = `hi ${r.name.split(" ")[0]}, here's your link to take over ${r.club}'s page on rally: ${claims.claimUrl(r.code)}\n\nsign in with this email. it works once and lasts 14 days.`;
    toast("link made · send it from your email");
    void Linking.openURL(`mailto:${r.email}?subject=${encodeURIComponent(`${r.club} on rally`)}&body=${encodeURIComponent(text)}`);
  });
  const sure = (msg: string) => (Platform.OS === "web" ? window.confirm(msg) : true);

  if (admin.isLoading) return <Screen title="club pages"><Loading /></Screen>;
  if (!admin.data) return <Screen title="club pages"><Empty title="the rally team only" /></Screen>;
  const list = q.data ?? [];
  return (
    <Screen title="club pages" right={<Pressable accessibilityLabel="New club page" hitSlop={8} onPress={() => { setF({ name: "", tagline: "", about: "", category: "interest", logo: null }); setMake(true); }}><Icon name="plus" size={22} color={c.ink} stroke={2.4} /></Pressable>}>
      {/* people who run a club and asked for its page, listed or not, from every school: check them, then send the link */}
      {(asks.data ?? []).length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>asking for their club · {asks.data!.length}</T>
          {asks.data!.map((a) => (
            <View key={a.id} style={{ gap: 10, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              <Row gap={12}>
                <Avatar name={a.club} path={a.logo_path} size={38} square />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight="bold" asis lines={1}>{a.club}</T>
                  <T size={13} asis lines={1}>{a.name} · {a.role}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{a.school} · {a.email} · {short(a.at)}</T>
                  {!a.listed ? <T size={12.5} color={c.roseInk}>not listed yet · saying yes makes its page</T> : null}
                </View>
              </Row>
              <ProofLine proof={a.proof} />
              <Row gap={8} style={{ flexWrap: "wrap" }}>
                <Button small label="send the link" loading={busy === "yes" + a.id} onPress={() => yes(a)} />
                <Button small kind="soft" label="no" loading={busy === "no" + a.id} onPress={() => { if (sure(`turn down ${a.name}? the request is deleted.`)) run("no" + a.id, async () => { await claims.adminClubAskNo(a.id); await qc.invalidateQueries({ queryKey: ["clubAsks"] }); }); }} />
              </Row>
            </View>
          ))}
        </View>
      ) : null}
      <Chips options={(schools.data ?? []).map((s) => [s.id, s.short_name] as const)} value={school} onChange={setSchool} />
      <Field value={find} onChangeText={setFind} placeholder="find a club" returnKeyType="search" />
      <Chips options={[["all", "all"], ["unclaimed", "unclaimed"], ["sent", "link sent"], ["claimed", "claimed"]] as const} value={state} onChange={setState} />
      {q.isLoading ? <Loading /> : !list.length ? <Empty quiet title="no clubs here" action="new club page" onAction={() => setMake(true)} /> : (
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {list.map((o, i) => (
            <Pressable key={o.id} accessibilityRole="button" onPress={() => setOne(o)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <Avatar name={o.name} path={o.logo_path} size={38} square bg={o.color ?? undefined} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" asis lines={1}>{o.name}</T>
                <T size={12.5} asis lines={1} color={o.state === "sent" ? c.roseInk : c.muted2}>
                  {o.state === "claimed" ? `claimed${o.owner ? ` · ${o.owner.full_name}${o.owner.at ? ` · ${short(o.owner.at)}` : ""}` : ""}` : o.state === "sent" ? `link sent · until ${short(o.link!.expires_at)}` : `unclaimed${o.events ? ` · ${o.events} ${o.events === 1 ? "event" : "events"}` : ""}${o.about ? "" : " · no about"}`}
                </T>
              </View>
              <Icon name="chevron" size={13} color={c.muted} />
            </Pressable>
          ))}
        </View>
      )}

      <Sheet open={!!one} onClose={() => setOne(null)} title={one?.name ?? ""} sub={one ? STATE[one.state] : undefined}>
        {one ? (
          <View style={{ gap: 14 }}>
            {one.state === "claimed" ? (
              <>
                <View style={{ gap: 2 }}>
                  <T size={15.5} weight="bold" asis>{one.owner?.full_name ?? "no owner on file"}</T>
                  <T size={13} color={c.muted2} asis>{[one.owner?.email, one.owner?.at ? `claimed ${short(one.owner.at)}` : null, one.owner?.by_link ? "with a link" : one.owner ? "started it themselves" : null].filter(Boolean).join(" · ")}</T>
                </View>
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <Button small kind="soft" label="open page" onPress={() => { const id = one.id; setOne(null); router.push(`/org/${id}` as never); }} />
                  <Button small kind="outline" label="remove the owner" loading={busy === "undo"} onPress={() => { if (sure(`take ${one.owner?.full_name ?? "the owner"} off ${one.name}? the page stays, and goes back to unclaimed.`)) run("undo", () => claims.adminClaimUndo(one.id), "back to unclaimed"); }} />
                </Row>
              </>
            ) : (
              <>
                {one.link ? (
                  <View style={{ gap: 8, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
                    <T size={13.5} weight="bold" asis>{claims.claimUrl(one.link.code)}</T>
                    <T size={12.5} color={c.muted2}>works once · until {short(one.link.expires_at)}</T>
                    <Row gap={8}>
                      <Button small label="copy link" icon="link" onPress={() => copy(one.link!.code)} />
                      <Button small kind="soft" label="revoke" loading={busy === "revoke"} onPress={() => run("revoke", () => claims.adminClaimRevoke(one.id), "link revoked")} />
                    </Row>
                  </View>
                ) : null}
                <Button label={one.link ? "make a new link" : "make claim link"} kind={one.link ? "soft" : "ink"} loading={busy === "link"}
                  onPress={() => run("link", async () => { const l = await claims.adminClaimLink(one.id); await copy(l.code); })} />
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <Button small kind="soft" icon="cal" label="add an event" onPress={() => { setE({ title: "", place: "", days: 7, hour: 19 }); setEv(true); }} />
                  <Button small kind="soft" icon="edit" label="edit page" onPress={() => { setF({ name: one.name, tagline: one.tagline ?? "", about: one.about ?? "", category: one.category, logo: one.logo_path }); setMake(true); }} />
                  <Button small kind="soft" label="open page" onPress={() => { const id = one.id; setOne(null); router.push(`/org/${id}` as never); }} />
                </Row>
                <T size={12.5} color={c.muted2}>{one.events ? `${one.events} upcoming ${one.events === 1 ? "event" : "events"} · ` : ""}shows publicly as "managed by rally" until it's claimed</T>
              </>
            )}
          </View>
        ) : null}
      </Sheet>

      <Sheet open={make} onClose={() => setMake(false)} title={one ? "edit page" : "new club page"}
        footer={<Button label={one ? "save" : "make the page"} disabled={f.name.trim().length < 2} loading={busy === "make"} onPress={() => run("make", async () => {
          const logo = f.logo && !f.logo.startsWith("orgs/") && /^(file|blob|data|content|ph):/.test(f.logo) ? await uploadImage("avatars", f.logo, "orgs") : f.logo;
          if (one) await claims.adminClubSave(one.id, { name: f.name, tagline: f.tagline, about: f.about, category: f.category, logo_path: logo ?? "" });
          else await claims.adminClubCreate({ school, name: f.name, tagline: f.tagline, about: f.about, category: f.category, logo_path: logo });
          setMake(false);
        }, one ? "saved" : "page made · it's public now")} />}>
        <View style={{ gap: 12 }}>
          <Row gap={12}>
            <Pressable accessibilityLabel="Logo" onPress={async () => { try { const uri = await pickPhoto([1, 1]); if (uri) setF({ ...f, logo: uri }); } catch (err) { toast(friendlyError(err)); } }}>
              {f.logo && /^(file|blob|data|content|ph|https?):/.test(f.logo) ? <Avatar name={f.name || "?"} uri={f.logo} size={56} square /> : <Avatar name={f.name || "?"} path={f.logo} size={56} square />}
            </Pressable>
            <View style={{ flex: 1 }}><Field label="name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="Chess Club" maxLength={60} /></View>
          </Row>
          <Field label="one line" value={f.tagline} onChangeText={(v) => setF({ ...f, tagline: v })} placeholder="casual and tournament chess" maxLength={40} />
          <Field label="about" value={f.about} onChangeText={(v) => setF({ ...f, about: v })} placeholder="a couple of sentences" multiline style={{ minHeight: 80 }} maxLength={600} />
          <Chips options={CATS} value={f.category} onChange={(k) => setF({ ...f, category: k })} />
        </View>
      </Sheet>

      <Sheet open={ev} onClose={() => setEv(false)} title="add an event" sub={one?.name}
        footer={<Button label="add" disabled={e.title.trim().length < 2} loading={busy === "ev"} onPress={() => run("ev", async () => {
          const d = new Date(); d.setDate(d.getDate() + e.days); d.setHours(e.hour, 0, 0, 0);
          await claims.adminClubEvent({ o: one!.id, title: e.title, starts_at: d.toISOString(), ends_at: null, location_name: e.place, description: "" }); setEv(false);
        }, "event added")} />}>
        <View style={{ gap: 12 }}>
          <Field label="event" value={e.title} onChangeText={(v) => setE({ ...e, title: v })} placeholder="first meeting" maxLength={80} />
          <Field label="where" value={e.place} onChangeText={(v) => setE({ ...e, place: v })} placeholder="Union 3606" maxLength={80} />
          <Row gap={0} style={{ height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignSelf: "flex-start" }}>
            <Pressable accessibilityLabel="A day earlier" onPress={() => setE({ ...e, days: Math.max(0, e.days - 1) })} style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }}><T size={17} weight="black">−</T></Pressable>
            <T size={14} weight="bold" asis style={{ minWidth: 110, textAlign: "center" }}>{(() => { const d = new Date(); d.setDate(d.getDate() + e.days); return d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase(); })()}</T>
            <Pressable accessibilityLabel="A day later" onPress={() => setE({ ...e, days: e.days + 1 })} style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }}><T size={17} weight="black">+</T></Pressable>
          </Row>
          <Chips options={HOURS.map(([h, l]) => [String(h), l] as const)} value={String(e.hour)} onChange={(k) => setE({ ...e, hour: Number(k) })} />
          <T size={12.5} color={c.muted2}>more detail (photo, end time, sign-ups) can be added from the event once it's up{one ? `, or by ${one.name}'s officer after they claim it` : ""}.</T>
        </View>
      </Sheet>
    </Screen>
  );
}
