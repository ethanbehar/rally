// Everything about you in one place, split by who can see it: what's on your profile, and what stays with you
// (or your school). Replaces the old "edit profile" popup, the separate name popup and the where-you-live page.
import { BANNER_SCENES, ProfileBanner, bannerSource } from "@/components/ProfileBanner";
import { polished, pol } from "@/lib/frost";
import { GOOSE_SCENES } from "@/components/ui";
import { RidePicker } from "@/components/RidePicker";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { igHandle, liSlug } from "@/components/Instagram";
import { HomePicker } from "@/components/HomePicker";
import { HometownField, MAJORS, SuggestField } from "@/components/Suggest";
import { ProgramsEditor } from "@/components/Programs";
import { Avatar, BANNERS, Button, Field, Loading, Row, Screen, T, useToast, Toggle as Switch, SheetScreen, SheetLoading, VerifiedBadge, Sheet, ActionList, DotsMenu } from "@/components/ui";
import { useMe, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { isAlbumLink } from "@/lib/music";
import { Song } from "@/components/Song";
import { shortName } from "@/lib/names";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

import { fromActivity, INTEREST_GROUPS } from "@/lib/interests";
export { INTERESTS } from "@/lib/interests";
const YEARS = () => { const y = new Date().getFullYear(); return Array.from({ length: 9 }, (_, i) => y - 2 + i); };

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
  const [extra, setExtra] = useState<"album" | "instagram" | "linkedin" | null>(null);
  const [d, setD] = useState<Record<string, string>>({});
  const [pro, setPro] = useState<string[]>([]);
  const [ints, setInts] = useState<string[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<"" | "avatar" | "banner">("");
  // the banner: your own photo, one of the duck scenes, or the colour from your name (the default)
  const [bannerOpen, setBannerOpen] = useState(false);
  const pickScene = async (path: string | null) => { setBannerOpen(false); try { await api.updateMe({ banner_path: path }); await refresh(); toast(path ? "banner updated" : "back to the default"); } catch (e) { toast(friendlyError(e)); } };
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [homeOpen, setHomeOpen] = useState(false);
  const [intsOpen, setIntsOpen] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const [touched, setTouched] = useState<string[]>([]);
  const saveRef = useRef<null | (() => Promise<void>)>(null);
  const sig = JSON.stringify([d, pro, ints, year, alt]);
  const [menu, setMenu] = useState(false);
  const [offCampus, setOffCampus] = useState(false);
  const [hallQ, setHallQ] = useState("");
  // what you've typed is filled in once, when your profile first arrives. it is never refilled after that, so
  // changing your photo half-way through doesn't throw away the rest of what you were editing
  const filled = useRef(false);
  useEffect(() => {
    const p = me.data; if (!p || filled.current) return;
    filled.current = true;
    setD({ bio: p.bio ?? "", major: p.major ?? "", hometown: p.hometown ?? "", instagram: (p as any).instagram ?? "", linkedin: (p as any).linkedin ?? "", song: p.album_url ?? "", mine: p.album_mine ? "1" : "" });
    setPro(proParse(p.pronouns ?? "")); setInts(p.interests ?? []); setYear(p.class_year ?? null); setAlt(p.personal_email ?? ""); setNameDraft(p.full_name);
  }, [me.data]);
  const school = useSchool();
  if (!me.data) return <SheetLoading />;
  const p = me.data;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: ["threads"] })]);   // interests come with their chats
  const daysLeft = p.name_changed_at ? Math.ceil((new Date(p.name_changed_at).getTime() + 60 * 864e5 - Date.now()) / 864e5) : 0;
  const mine = homes.data?.mine ?? null;
  const all = homes.data?.homes ?? [];
  const off = all.find((h) => h.kind === "off");
  const halls = all.filter((h) => h.kind === "hall" && h.name.toLowerCase().includes(hallQ.trim().toLowerCase()));
  const locked = mine?.can_switch_at && new Date(mine.can_switch_at) > new Date() ? new Date(mine.can_switch_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase() : null;
  const dirty = d.bio !== (p.bio ?? "") || d.major !== (p.major ?? "") || d.hometown !== (p.hometown ?? "") || (igHandle(d.instagram) ?? (d.instagram ?? "").trim()) !== ((p as any).instagram ?? "") || (liSlug(d.linkedin) ?? (d.linkedin ?? "").trim()) !== ((p as any).linkedin ?? "") || (d.song ?? "") !== (p.album_url ?? "") || !!d.mine !== !!p.album_mine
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
  // edits save themselves a moment after you stop typing: no save button. a field that doesn't look right yet
  // (an instagram handle, a personal email) holds the save and says so under itself
  const mail = alt.trim().toLowerCase();
  const igBad = !!(d.instagram ?? "").trim() && !igHandle(d.instagram);
  const liBad = !!(d.linkedin ?? "").trim() && !liSlug(d.linkedin);
  const songBad = !!(d.song ?? "").trim() && !isAlbumLink(d.song);
  const mailBad = !!mail && (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail) || /\.edu$/i.test(mail));
  const saveAll = async (): Promise<boolean> => {
    if (igBad || liBad || mailBad || songBad) return false;
    setBusy(true);
    try {
      await api.updateMe({ bio: d.bio || null, major: d.major || null, pronouns: proText(pro) || null, hometown: d.hometown || null, instagram: igHandle(d.instagram), linkedin: liSlug(d.linkedin), album_url: (d.song ?? "").trim() || null, album_mine: !!(d.song ?? "").trim() && !!d.mine, interests: ints, ...(year ? { class_year: year } : {}), personal_email: mail || null } as never);
      await refresh(); setSavedAt(Date.now());
      return true;
    } catch (e) { toast(friendlyError(e)); return false; } finally { setBusy(false); }
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/you"));
  // leaving with changes: save them or drop them, your call
  const tryClose = () => {
    if (!dirty) return leave();
    Alert.alert("you have unsaved changes", "save them before you go?", [
      { text: "discard", style: "destructive", onPress: leave },
      { text: "save", onPress: async () => { if (igBad || liBad || mailBad || songBad) { toast("fix the highlighted field first"); return; } if (await saveAll()) leave(); } },
    ]);
  };
  // a box you've typed in this time shows a small tick once what's in it is saved
  const ok = (k: string, now: string, saved: string) => touched.includes(k) && !busy && now.trim() === saved.trim();
  const touch = (k: string) => { if (!touched.includes(k)) setTouched([...touched, k]); };
  const joinHome = async (id: string, area?: string | null, label?: string) => {
    setBusy(true);
    try { await api.joinHome(id, area); await Promise.all([homes.refetch(), qc.invalidateQueries({ queryKey: ["threads"] })]); setHomeOpen(false); setHallQ(""); toast(`you're in ${label ?? "your new space"}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const box = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 12 } as const;
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card } as const);
  const activity = fromActivity(likes.data?.categories ?? []).filter((n) => !ints.includes(n)).slice(0, 6);

  return (
    <SheetScreen pad={false} onClose={tryClose}
      // stays put while the page scrolls under it: what this is, save (only when something changed), and the menu
      header={
        <Row gap={8}>
          <T size={20} weight="display" style={{ flex: 1 }}>edit profile</T>
          {/* save sits here all the time, in the dots' old spot: beige and greyed out until there's something to save */}
          {(() => { const can = dirty && !busy && !igBad && !liBad && !mailBad && !songBad; return (
            <Pressable accessibilityRole="button" accessibilityLabel="Save" accessibilityState={{ disabled: !can }} disabled={!can} onPress={saveAll}
              style={({ pressed }) => ({ height: 34, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", flexDirection: "row", alignItems: "center", gap: 5, ...pol(c, can ? (pressed ? fx.inkDeep : c.ink) : c.soft)})}>
              {!dirty && savedAt ? <Icon name="check" size={12} color={c.muted2} stroke={2.6} /> : null}
              <T size={13.5} weight="bold" color={can ? c.bg : c.muted2}>{busy ? "saving…" : !dirty && savedAt ? "saved" : "save"}</T>
            </Pressable>
          ); })()}
        </Row>
      }>
      {/* the banner with your photo on it, the way it looks on your profile. each has its own camera */}
      <View>
        <Pressable accessibilityLabel="Change your banner" onPress={() => setBannerOpen(true)} style={{ height: 132, overflow: "hidden", ...pol(c, c.soft)}}>
          <ProfileBanner path={p.banner_path} name={p.full_name} />
          <View style={{ position: "absolute", right: 10, bottom: 10, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: "rgba(30,20,15,0.55)", flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="camera" size={13} color={fx.cream} /><T size={12} weight="bold" color={fx.cream}>{photoBusy === "banner" ? "saving…" : "banner"}</T>
          </View>
        </Pressable>
        {/* your own banner can go, and the default comes back */}
        {p.banner_path ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove your banner" hitSlop={6} onPress={async () => { try { await api.updateMe({ banner_path: null }); await refresh(); toast("back to the default"); } catch (e) { toast(friendlyError(e)); } }}
            style={({ pressed }) => ({ position: "absolute", right: 10, top: 10, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: "rgba(30,20,15,0.55)", flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.8 : 1 })}>
            <Icon name="close" size={11} color={fx.cream} stroke={2.6} /><T size={12} weight="bold" color={fx.cream}>remove</T>
          </Pressable>
        ) : null}
        <Pressable accessibilityLabel="Change your photo" onPress={() => photo("avatar")} style={{ alignSelf: "flex-start", marginLeft: 14, marginTop: -44 }}>
          <View style={{ borderRadius: 48, borderWidth: 4, borderColor: c.bg, opacity: photoBusy === "avatar" ? 0.5 : 1 }}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={84} /></View>
          <View style={{ position: "absolute", right: 0, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: c.ink, borderWidth: 3, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={13} color={c.bg} /></View>
        </Pressable>
        {p.avatar_path ? <Pressable hitSlop={8} onPress={async () => { try { await api.updateMe({ avatar_path: null }); await refresh(); toast("photo removed · showing your initials"); } catch (e) { toast(friendlyError(e)); } }} style={{ position: "absolute", left: 116, bottom: 6 }}><T size={12.5} weight="bold" color={c.muted2}>remove photo</T></Pressable> : null}
      </View>
      {/* your name and line, the same as at the top of your profile, so you see what you're changing */}
      <View style={{ marginTop: -8, paddingHorizontal: 16, gap: 2 }}>
        <Row gap={6}><T size={22} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={15} /> : null}</Row>
        <T size={13} color={c.muted2} asis lines={1}>{[year ? `class of '${String(year).slice(2)}` : null, d.major || null, pro.length ? pro.join("/") : null].filter(Boolean).join(" · ") || "add your year and major below"}</T>
        <T size={12.5} color={c.muted2} asis>friends see your full name. everyone else sees {shortName(p.full_name)}</T>
      </View>

      <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 56 }}>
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
            <Pressable accessibilityLabel="Change your name" disabled={daysLeft > 0} onPress={() => setNameOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: rad.md, ...pol(c, c.soft)}}>
              <Icon name="lock" size={14} color={c.muted2} />
              <T size={16} weight="semi" asis style={{ flex: 1 }}>{p.full_name}</T>
              <T size={12.5} weight="bold" color={c.muted2}>{daysLeft > 0 ? `locked ${daysLeft}d` : "change"}</T>
            </Pressable>
          )}
        </View>
        <Field label="bio" saved={ok("bio", d.bio ?? "", p.bio ?? "")} onChangeText={(v) => { touch("bio"); setD({ ...d, bio: v }); }} value={d.bio ?? ""} multiline maxLength={150} placeholder="a line about you"  style={{ minHeight: 42, paddingTop: 10, paddingBottom: 10 }} />
        <ProgramsEditor schoolName={school.data?.name ?? "your school"} major={p.major} year={p.class_year} month={(p as any).grad_month} grad={!!(p as any).grad_student} onSaved={(lead) => { if (lead !== null) setD((x) => ({ ...x, major: lead })); refresh(); }} />
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>class year</T>
          {/* the year across the full width, then one clear row for when and how you're finishing: early or late,
              grad school, time off */}
          <View style={{ gap: 8 }}>
            <YearStrip year={year} onPick={setYear} chip={chip} />
            {(p as any).role !== "alum" ? (
              <Pressable accessibilityLabel="Graduating" onPress={() => router.push("/graduating" as never)} style={({ pressed }) => ({ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: pressed ? c.press : c.card })}>
                <Icon name="cap" size={15} color={c.muted} />
                <T size={13.5} weight="bold" lines={1} style={{ flex: 1 }}>{(p as any).grad_student ? "grad school" : (p as any).grad_status === "away" ? "time off" : (p as any).grad_status === "graduating" ? "graduating" : `graduating ${(p as any).grad_month === 12 ? "december" : "may"} '${String(p.class_year ?? "").slice(2)}`}{(p as any).grad_student ? ` · ${(p as any).grad_month === 12 ? "dec" : "may"} '${String(p.class_year ?? "").slice(2)}` : ""}</T>
                <Icon name="chevron" size={11} color={c.muted} />
              </Pressable>
            ) : null}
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
        {/* the extras on your profile (an album, instagram, linkedin), each one a card you add, not a row of empty boxes */}
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>on your profile</T>
          {(["album", "instagram", "linkedin"] as const).filter((k) => (k === "album" ? (d.song ?? "").trim() : (d[k] ?? "").trim()) || extra === k).map((k) => (
            <View key={k} style={{ gap: 8, padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Row gap={8}>
                <Icon name={k === "album" ? "star" : k === "instagram" ? "camera" : "idcard"} size={15} color={c.ink} />
                <T size={14.5} weight="black" style={{ flex: 1 }}>{k === "album" ? "the album on repeat" : k}</T>
                <Pressable hitSlop={8} onPress={() => { if (k === "album") setD({ ...d, song: "", mine: "" }); else { touch(k); setD({ ...d, [k]: "" }); } setExtra(null); }}><T size={12.5} weight="bold" color={c.roseInk}>remove</T></Pressable>
              </Row>
              {k === "instagram" ? (
                <>
                  <Field saved={ok("instagram", igHandle(d.instagram) ?? "", (p as any).instagram ?? "") && !igBad} value={d.instagram ?? ""} onChangeText={(v) => { touch("instagram"); setD({ ...d, instagram: v }); }} autoCapitalize="none" autoCorrect={false} placeholder="@yourhandle" maxLength={40} autoFocus={extra === "instagram"} style={{ minHeight: 42 }} />
                  {igBad ? <T size={12} color={c.danger}>that doesn't look like an instagram handle</T> : null}
                </>
              ) : k === "linkedin" ? (
                <>
                  <Field saved={ok("linkedin", liSlug(d.linkedin) ?? "", (p as any).linkedin ?? "") && !liBad} value={d.linkedin ?? ""} onChangeText={(v) => { touch("linkedin"); setD({ ...d, linkedin: v }); }} autoCapitalize="none" autoCorrect={false} placeholder="paste your profile link" maxLength={140} autoFocus={extra === "linkedin"} style={{ minHeight: 42 }} />
                  {liBad ? <T size={12} color={c.roseInk}>paste the link from your LinkedIn profile (linkedin.com/in/…)</T> : null}
                </>
              ) : (
                <AlbumPick value={d.song ?? ""} mine={!!d.mine} bad={songBad} onPick={(url) => setD({ ...d, song: url })} onMine={(m) => setD({ ...d, mine: m ? "1" : "" })} />
              )}
            </View>
          ))}
          {(() => {
            const left = (["album", "instagram", "linkedin"] as const).filter((k) => !(k === "album" ? (d.song ?? "").trim() : (d[k] ?? "").trim()) && extra !== k);
            return left.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {left.map((k) => (
                  <Pressable key={k} onPress={() => setExtra(k)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, backgroundColor: pressed ? c.press : "transparent" })}>
                    <Icon name="plus" size={13} color={c.ink} /><T size={13} weight="bold">{k === "album" ? "an album" : k}</T>
                  </Pressable>
                ))}
              </View>
            ) : null;
          })()}
        </View>
        <View style={{ gap: 8 }}>
          <RidePicker />
          <Row><T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>interests</T><T size={12} color={c.muted2}>{ints.length}/8</T></Row>
          {/* yours, as filled pills (tap one to take it off), and a pill to add more */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ints.map((x) => (
              <Pressable key={x} accessibilityLabel={`Remove ${x}`} onPress={() => setInts(ints.filter((i) => i !== x))} style={({ pressed }) => ({ height: 34, paddingLeft: 13, paddingRight: 9, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.ink, opacity: pressed ? 0.8 : 1 })}>
                <T size={13.5} weight="bold" color={c.bg}>{x}</T><Icon name="close" size={11} color={c.bg} stroke={2.6} />
              </Pressable>
            ))}
            <Pressable accessibilityLabel="Add interests" onPress={() => setIntsOpen(!intsOpen)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.grey2, backgroundColor: pressed ? c.press : "transparent" })}>
              <Icon name={intsOpen ? "check" : "plus"} size={12} color={c.ink} stroke={2.6} /><T size={13.5} weight="bold">{intsOpen ? "done" : ints.length ? "add" : "add your interests"}</T>
            </Pressable>
          </View>
          {/* what your activity points at: tap one to make it yours */}
          {activity.length ? (
            <View style={{ gap: 6 }}>
              <Row gap={5}><Icon name="lock" size={11} color={c.muted2} /><T size={12} weight="bold" color={c.muted2}>from your activity · only you see these</T></Row>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {activity.map((x) => (
                  <Pressable key={x} accessibilityLabel={`Add ${x}`} onPress={() => { if (ints.length >= 8) { toast("that's 8 · take one off first"); return; } setInts([...ints, x]); }} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                    <T size={13} weight="bold" color={c.muted2}>{x}</T><Icon name="plus" size={11} color={c.muted2} stroke={2.6} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {intsOpen ? (
            <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 12 }}>
              {INTEREST_GROUPS.map(([g, xs]) => (
                <View key={g} style={{ gap: 6 }}>
                  <T size={12} weight="bold" color={c.muted2}>{g}</T>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {xs.map((x) => {
                      const on = ints.includes(x);
                      return <Pressable key={x} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { if (!on && ints.length >= 8) { toast("that's 8 · take one off first"); return; } setInts(on ? ints.filter((i) => i !== x) : [...ints, x]); }} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.card }}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{x}</T></Pressable>;
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <T size={12} color={c.muted2}>helps match you with friends and events. shown on your profile.</T>
        </View>
      </View>

      <Head title="only you" sub="never on your profile" />
      <View style={box}>
        {/* where you live */}
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>where you live</T>
          {!homeOpen ? (
            <Pressable onPress={() => { if (locked) { toast(`you can switch once a month · next on ${locked}`); return; } setHomeOpen(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.line, backgroundColor: pressed ? c.press : c.card })}>
              <View style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={mine?.kind === "off" ? "pin" : "home"} size={16} color={mine ? c.ink : c.muted2} /></View>
              <View style={{ flex: 1 }}>
                <T size={15} weight="bold" asis lines={1} color={mine ? c.ink : c.muted2}>{mine ? (mine.kind === "off" ? (mine.area ?? "off campus") : mine.name) : "add your hall or area"}</T>
                {mine ? <T size={12} color={c.muted2}>{mine.kind === "off" ? "off campus" : "on campus"}</T> : null}
              </View>
              <T size={12.5} weight="bold" color={c.muted2}>{locked ? `locked until ${locked}` : mine ? "change" : "add"}</T>
            </Pressable>
          ) : (
            <HomePicker onDone={() => setHomeOpen(false)} onCancel={() => setHomeOpen(false)} onRemove={async () => { try { await api.leaveHome(); await homes.refetch(); setHomeOpen(false); toast("removed"); } catch (e) { toast(friendlyError(e)); } }} />
          )}
        </View>

        <View style={{ height: 1, backgroundColor: c.div }} />
        {/* the verified check */}
        <Pressable onPress={() => router.push("/verify")} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: rad.md, ...pol(c, p.verified ? c.blue : c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="check" size={17} color={c.ink} stroke={2.6} /></View>
          <View style={{ flex: 1 }}><T size={15} weight="bold">{p.verified ? "you're verified" : "get the verified check"}</T>{p.verified ? null : <T size={12.5} color={c.muted2}>your id and a selfie, about 30 seconds. needed to cash out.</T>}</View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>

        <View style={{ height: 1, backgroundColor: c.div }} />
        <View style={{ gap: 6 }}>
          <Field label="personal email" saved={ok("email", mail, p.personal_email ?? "") && !mailBad} value={alt} onChangeText={(v) => { touch("email"); setAlt(v); }} placeholder="you@gmail.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={120}  style={{ minHeight: 42 }} />
          {mailBad ? <T size={12} color={c.danger}>{/\.edu$/i.test(mail) ? "use a personal email · your school one shuts off" : "that email doesn't look right yet"}</T> : null}
          <T size={12} color={c.muted2} asis>keep rally after you graduate. add a personal email before your school turns off your .edu one. only you see it.</T>
        </View>
      </View>

      </View>
      <Sheet open={bannerOpen} onClose={() => setBannerOpen(false)} title="your banner" sub="your own photo, or one of the scenes">
        <Button kind="outline" icon="camera" label={photoBusy === "banner" ? "saving…" : "upload a photo"} onPress={() => { setBannerOpen(false); void photo("banner"); }} />
        {/* "or", between the two ways to do it */}
        <Row gap={10}><View style={{ flex: 1, height: 1, backgroundColor: c.line }} /><T size={12.5} weight="bold" color={c.muted2}>or pick one</T><View style={{ flex: 1, height: 1, backgroundColor: c.line }} /></Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {/* the plain colour first, then the duck scenes, then the drawn ones */}
          {BANNER_SCENES.map(([k, label]) => { const on = p.banner_path === "scene:" + k; return (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`The ${label} banner`} onPress={() => pickScene("scene:" + k)} style={({ pressed }) => ({ width: "48%", gap: 4, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ height: 76, borderRadius: rad.md, overflow: "hidden", borderWidth: on ? 2.5 : 0, borderColor: c.ink }}><Image source={bannerSource("scene:" + k)!} style={{ flex: 1 }} contentFit="cover" /></View>
              <T size={12.5} weight="bold" color={on ? c.ink : c.muted2}>{label}</T>
            </Pressable>
          ); })}
          <Pressable accessibilityRole="radio" accessibilityState={{ selected: !p.banner_path }} accessibilityLabel="A plain color" onPress={() => pickScene(null)} style={({ pressed }) => ({ width: "48%", gap: 4, opacity: pressed ? 0.85 : 1 })}>
            <View style={{ height: 76, borderRadius: rad.md, overflow: "hidden", borderWidth: !p.banner_path ? 2.5 : 0, borderColor: c.ink }}><ProfileBanner path={null} name={p.full_name} /></View>
            <T size={12.5} weight="bold" color={!p.banner_path ? c.ink : c.muted2}>plain color</T>
          </Pressable>
        </View>
      </Sheet>
    </SheetScreen>
  );
}

function YearStrip({ year, onPick, chip }: { year: number | null | undefined; onPick: (y: number) => void; chip: (on: boolean) => object }) {
  const c = useColors();
  const ref = useRef<ScrollView>(null);
  const W = 64, STEP = W + 6;
  const years = YEARS();
  const [x, setX] = useState(0);
  const [w, setW] = useState(0);
  const max = Math.max(0, years.length * STEP - 6 + 56 - w);
  const centre = (y: number | null | undefined, animated: boolean) => {
    const i = years.indexOf(y ?? new Date().getFullYear() + 1);
    if (i >= 0) ref.current?.scrollTo({ x: Math.max(0, i * STEP - 2 * STEP + 28), animated });
  };
  useEffect(() => { const t = setTimeout(() => centre(year, false), 30); return () => clearTimeout(t); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // arrows at each end show there's more to drag to, and move a few years when tapped
  const arrow = (side: "l" | "r") => {
    const off = side === "l" ? x < 4 : x > max - 4;
    return (
      <Pressable accessibilityLabel={side === "l" ? "Earlier years" : "Later years"} disabled={off} hitSlop={6}
        onPress={() => ref.current?.scrollTo({ x: Math.max(0, Math.min(max, x + (side === "l" ? -3 : 3) * STEP)), animated: true })}
        style={{ position: "absolute", top: 0, bottom: 0, [side === "l" ? "left" : "right"]: 0, width: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.card, opacity: off ? 0 : 1 }}>
        <Icon name={side === "l" ? "back" : "chevron"} size={15} color={c.ink} stroke={2.6} />
      </Pressable>
    );
  };
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} snapToInterval={STEP} decelerationRate="fast" scrollEventThrottle={32} onScroll={(e) => setX(e.nativeEvent.contentOffset.x)} contentContainerStyle={{ gap: 6, paddingHorizontal: 28 }}>
        {years.map((y) => <Pressable key={y} accessibilityState={{ selected: year === y }} onPress={() => { onPick(y); centre(y, true); }} style={[chip(year === y), { width: W, alignItems: "center", paddingHorizontal: 0 }]}><T size={14} weight="bold" color={year === y ? c.bg : c.ink}>'{String(y).slice(2)}</T></Pressable>)}
      </ScrollView>
      {arrow("l")}{arrow("r")}
    </View>
  );
}

/** The album on repeat: search it by name (Spotify's catalog, or Apple's), tap it. Pasting a link still works. */
function AlbumPick({ value, mine, bad, onPick, onMine }: { value: string; mine: boolean; bad: boolean; onPick: (url: string) => void; onMine: (m: boolean) => void }) {
  const c = useColors();
  const [q, setQ] = useState("");
  const [paste, setPaste] = useState(false);
  const term = q.trim();
  const res = useQuery({ queryKey: ["musicSearch", term], queryFn: () => api.musicSearch(term), enabled: term.length >= 2 && !/^https?:/i.test(term), staleTime: 10 * 60_000 });
  if (value.trim() && !bad) return (
    <View style={{ gap: 8 }}>
      <Song url={value.trim()} />
      <Row gap={14}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: mine }} onPress={() => onMine(!mine)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4, flex: 1 }}>
          <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: mine ? 0 : 1.8, borderColor: c.line, backgroundColor: mine ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{mine ? <Icon name="check" size={11} color={c.bg} stroke={3} /> : null}</View>
          <T size={13.5} weight="bold">i made this</T>
        </Pressable>
        <Pressable hitSlop={8} onPress={() => onPick("")}><T size={12.5} weight="bold" color={c.muted2}>pick another</T></Pressable>
      </Row>
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      {paste ? <Field value={value} onChangeText={onPick} autoCapitalize="none" autoCorrect={false} placeholder="paste a spotify or apple music album link" maxLength={300} autoFocus style={{ minHeight: 42 }} />
        : <Field value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} placeholder="search an album or artist" maxLength={80} autoFocus style={{ minHeight: 42 }} />}
      {bad ? <T size={12} color={c.danger}>that's not an album link. paste an album from spotify, apple music, youtube music or soundcloud</T> : null}
      {!paste ? (res.data ?? []).slice(0, 6).map((a) => (
        <Pressable key={a.url} onPress={() => onPick(a.url)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
          {a.art ? <Image source={{ uri: a.art }} style={{ width: 44, height: 44, borderRadius: 6 }} contentFit="cover" /> : <View style={{ width: 44, height: 44, borderRadius: 6, ...pol(c, c.soft)}} />}
          <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{a.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{a.artist}{a.year ? ` · ${a.year}` : ""}</T></View>
        </Pressable>
      )) : null}
      {!paste && term.length >= 2 && res.isFetched && !(res.data ?? []).length ? <T size={12.5} color={c.muted2}>nothing found for that</T> : null}
      <Row><T size={12} color={c.muted2} style={{ flex: 1 }}>yours if you make music. if not, the one you actually play the most.</T><Pressable hitSlop={8} onPress={() => setPaste(!paste)}><T size={12.5} weight="bold" color={c.muted2}>{paste ? "search instead" : "paste a link"}</T></Pressable></Row>
    </View>
  );
}
