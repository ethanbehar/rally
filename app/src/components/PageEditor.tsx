// The full-screen page editor: a club's page (its officers, or the rally team before anyone claims it) and a booking
// page. Everything on the page is a block you tap to edit. The parts every page has, the top and the about, look like
// blocks too, they just stay where they are. Each change saves as it's made.
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { Button, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import type { OrgPage } from "@/lib/api";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

/** The top of a page: its picture, with the name and a line or two over it in cream. */
export function PageTop({ banner, avatar, name, sub, line, height = 230, mark }: { banner: ReactNode; avatar: ReactNode; name: string; sub?: string | null; line?: string | null; height?: number; /** a small star before the line (a booking page's proof) */ mark?: boolean }) {
  return (
    <View style={{ height, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end" }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{banner}</View>
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.12)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.78)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View pointerEvents="none" style={{ padding: 16, gap: 9 }}>
        <Row gap={12}>
          {avatar}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={26} weight="display" asis lines={2} color={fx.creamWarm} style={{ lineHeight: 30 }}>{name}</T>
            {sub ? <T size={14.5} weight="bold" asis lines={2} color={fx.creamWarm}>{sub}</T> : null}
          </View>
        </Row>
        {line ? <Row gap={7}>{mark ? <Icon name="star" size={15} color={fx.creamWarm} solid /> : null}<T size={15.5} weight="black" asis lines={2} color={fx.creamWarm} style={{ flex: 1 }}>{line}</T></Row> : null}
      </View>
    </View>
  );
}

/** One line to fill in on the "top" sheet. */
export type TopField = { key: string; label: string; ph: string; max: number; plain?: boolean };

export function PageEditor({ title, right, above, org, page, onSave, events = [], top, name, avatar, fields, values, extra, onTop, onLogo, about, aboutPh, aboutMax, onAbout }: {
  title: string; right?: ReactNode; /** settings that aren't on the page (its link, taking bookings) */ above?: ReactNode;
  org: { id: string; name: string }; page: OrgPage; onSave: (p: OrgPage) => Promise<void>; events?: { id: string; title: string; starts_at: string }[];
  top: ReactNode; name: string; avatar: ReactNode; fields: TopField[]; values: Record<string, string>; /** more on the top sheet (what kind it is) */ extra?: ReactNode;
  onTop: (v: Record<string, string>) => Promise<unknown>; onLogo: (path: string) => Promise<unknown>;
  about: string; aboutPh: string; aboutMax: number; onAbout: (t: string) => Promise<unknown>;
}) {
  const c = useColors();
  const toast = useToast();
  const [sheet, setSheet] = useState<"" | "top" | "about">("");
  const [v, setV] = useState(values);
  const [words, setWords] = useState(about);
  const [busy, setBusy] = useState("");
  useEffect(() => { if (sheet === "top") setV(values); if (sheet === "about") setWords(about); }, [sheet]);   // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (key: string, fn: () => Promise<unknown>, close?: boolean) => { setBusy(key); try { await fn(); if (close) setSheet(""); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const picture = (key: string, aspect: [number, number], bucket: "avatars" | "media", folder: string, use: (path: string) => Promise<unknown>) => run(key, async () => { const uri = await pickPhoto(aspect); if (uri) await use(await uploadImage(bucket, uri, folder)); });
  return (
    <Screen title={title} right={right}>
      {above}
      <OrgPageBlocks org={org} page={page} events={events} editable startEditing onSave={onSave} fixed={[
        { key: "top", icon: "image", label: "the top", view: top, onEdit: () => setSheet("top") },
        { key: "about", icon: "list", label: "about", onEdit: () => setSheet("about"), view: about.trim() ? <View style={{ borderRadius: rad.lg, padding: 16, backgroundColor: c.card }}><T size={15.5} asis style={{ lineHeight: 23 }}>{about}</T></View> : <T size={13.5} color={c.muted2}>{aboutPh}</T> },
      ]} />
      <Sheet open={sheet === "top"} onClose={() => setSheet("")} title="the top" footer={<Button label="save" loading={busy === "top"} disabled={"name" in v && v.name.trim().length < 2} onPress={() => run("top", () => onTop(v), true)} />}>
        <Row gap={10}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change the picture" onPress={() => picture("logo", [1, 1], "avatars", "orgs", onLogo)} style={{ alignItems: "center", gap: 6 }}>
            {avatar}
            <T size={12.5} weight="bold" color={c.roseInk}>{busy === "logo" ? "saving…" : "change"}</T>
          </Pressable>
          <View style={{ flex: 1, gap: 8 }}>
            <Button small kind="soft" icon="camera" label={page.banner_path ? "change the big photo" : "add a big photo"} loading={busy === "banner"} onPress={() => picture("banner", [16, 9], "media", "org-banner", (path) => onSave({ ...page, banner_path: path }))} />
            {page.banner_path ? <Button small kind="outline" label="take it off" onPress={() => run("banner", () => onSave({ ...page, banner_path: undefined }))} /> : null}
          </View>
        </Row>
        {fields.map((f) => <Field key={f.key} label={f.label} value={v[f.key] ?? ""} onChangeText={(t) => setV({ ...v, [f.key]: t })} placeholder={f.ph} maxLength={f.max} autoCapitalize={f.plain ? "none" : undefined} autoCorrect={!f.plain} />)}
        {"name" in values ? null : <T size={12.5} color={c.muted2} asis>{name}'s name can only be changed by the rally team. message us from help.</T>}
        {extra}
      </Sheet>
      <Sheet open={sheet === "about"} onClose={() => setSheet("")} title="about" footer={<Button label="save" loading={busy === "about"} onPress={() => run("about", () => onAbout(words.trim()), true)} />}>
        <Field value={words} onChangeText={setWords} multiline maxLength={aboutMax} placeholder={aboutPh} style={{ minHeight: 140 }} />
      </Sheet>
    </Screen>
  );
}
