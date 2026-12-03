import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Field, Loading, Logo, Row, Sheet, T, useToast } from "@/components/ui";
import { friendlyError, supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const SAVED = "rally.waitlist";
type Status = { key: string; name: string | null; count: number; position?: number; open?: boolean; code?: string; brought?: number };
const TOUR: [string, string, string][] = [
  ["home", "everything happening on campus", "events, free food and what your friends saved, in one feed"],
  ["map", "see who's out", "friends who share their spot, and what's going on near you"],
  ["event", "every event, one tap to save", "see who's going, add it to your week, bring a friend"],
  ["org", "your clubs, without the group chat chaos", "join, follow, get the announcements that matter"],
  ["campus", "the whole campus at a glance", "new clubs, photo of the week, activities"],
  ["deals", "student deals nearby", "show your rally card at local spots"],
];

/** A school that isn't on Rally yet: join its list, see how many are waiting, share it, offer to be the campus rep,
 *  and look around the app in the meantime. Reached from sign-in (your school email) or a shared link (?school=). */
export default function Join() {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const p = useLocalSearchParams<{ email?: string; school?: string; ref?: string; r?: string }>();
  const refCode = (p.r ?? p.ref ?? "").trim().toLowerCase();
  const [email, setEmail] = useState((p.email ?? "").trim().toLowerCase());
  const [nm, setNm] = useState("");
  const [st, setSt] = useState<Status | null>(null);
  const [joined, setJoined] = useState(false);
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [repOpen, setRepOpen] = useState(false);
  const [repNote, setRepNote] = useState("");
  const [repDone, setRepDone] = useState(false);
  const [tour, setTour] = useState(0);
  const tourRef = useRef<ScrollView>(null);
  const W = Math.min(width, 560) - 40;

  // where we start: a shared link's school, this phone's earlier sign-up, or the email from sign-in
  useEffect(() => {
    if (refCode) AsyncStorage.setItem("rally.ref", refCode).catch(() => {});
    (async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(SAVED)) || "null") as { email: string } | null;
        const e = (p.email ?? saved?.email ?? "").trim().toLowerCase();
        if (e) {
          setEmail(e);
          const r = (await supabase.rpc("email_check", { e })).data as any;
          if (r?.state === "open") { router.replace(`/sign-in?prefill=${encodeURIComponent(e)}`); return; }
          if (r?.state === "waitlist") {
            setSt({ key: r.key, name: r.name, count: r.count });
            if (r.joined) {
              const m = (await supabase.rpc("waitlist_me", { e })).data as any;
              if (m) { setSt({ key: m.key, name: m.name, count: m.count, position: m.position, code: m.code, brought: m.brought }); setRepDone(!!m.rep); }
              setJoined(true);
            } else if (!r.name) setNeedName(true);
          }
        } else if (refCode) {
          const r = (await supabase.rpc("ref_info", { code: refCode })).data as any;
          // a friend's link: their school's list if they're waiting; if they're already on rally we don't know your school yet
          if (r?.key) setSt({ key: r.key, name: r.name, count: r.count ?? 0 });
        } else if (p.school) {
          const r = (await supabase.rpc("waitlist_count", { k: p.school })).data as any;
          if (r) setSt({ key: r.key, name: r.name, count: r.count, open: r.open });
        }
      } catch { /* the page still works without the lookups */ }
      setLoading(false);
    })();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const join = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)) { toast("enter your school email"); return; }
    setBusy(true);
    try {
      const chk = (await supabase.rpc("email_check", { e })).data as any;
      if (chk?.state === "open") { router.replace(`/sign-in?prefill=${encodeURIComponent(e)}`); return; }
      if (chk?.state !== "waitlist") { toast("use your school email so we count you for your school"); return; }
      if (!chk.name && nm.trim().length < 2) { setSt({ key: chk.key, name: null, count: chk.count }); setNeedName(true); return; }
      const { data, error } = await supabase.rpc("join_waitlist", { e, nm: nm.trim() || null, r: refCode || null });
      if (error) throw error;
      const r = data as any;
      setSt({ key: r.key, name: r.name, count: r.count, position: r.position, code: r.code, brought: r.brought }); setJoined(true); setNeedName(false);
      AsyncStorage.setItem(SAVED, JSON.stringify({ email: e })).catch(() => {});
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };

  const short = (st?.name ?? "your school").replace(/^(the )?university of /i, "").replace(/ university$/i, "");
  // your own link: whoever joins through it counts as someone you brought
  const link = st?.code ? `https://rallyu.app/join?r=${st.code}` : st ? `https://rallyu.app/join?school=${encodeURIComponent(st.key)}` : "https://rallyu.app";
  const share = async () => {
    const msg = `${st?.count ?? ""} of us at ${short} are waiting for Rally, the campus app for events, clubs and friends. join the list so it opens here: ${link}`;
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && (navigator as any).share) await (navigator as any).share({ text: msg });
      else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied · paste it in your group chats"); }
      else await Share.share({ message: msg });
      if (email) supabase.rpc("waitlist_shared", { e: email }).then(() => {}, () => {});
    } catch { /* closed the share sheet */ }
  };

  const card = { borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 16, gap: 8 } as const;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 54, paddingBottom: 90 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: "100%", maxWidth: 560, gap: 16 }}>
        <Row gap={8}><Logo height={34} /><T size={22} weight="display" onPress={() => router.push("/welcome")}>rally</T></Row>
        {loading ? <Loading /> : joined && st ? (
          <>
            <View style={{ gap: 6 }}>
              <T size={15} weight="bold" color={c.roseInk}>you're on the list{st.position ? ` · #${st.position}` : ""}</T>
              <T size={34} weight="display" asis style={{ lineHeight: 38 }}>{st.count} {st.count === 1 ? "student" : "students"} at {short} {st.count === 1 ? "is" : "are"} waiting</T>
              <T size={15} color={c.muted2} asis>rally opens one campus at a time. we'll email you the day it opens at {short}.</T>
            </View>
            <View style={[card, { backgroundColor: c.pink, borderColor: c.pink }]}>
              <T size={17} weight="display" color={c.pinkInk}>share to bring rally here faster</T>
              <T size={14} color={c.pinkInk}>the schools with the longest lists open first. a group chat or two goes a long way.</T>
              <Button label="share your link" icon="send" onPress={share} />
              <T size={12.5} color={c.pinkInk} asis>{link.replace("https://", "")}{st.brought ? ` · ${st.brought} joined through you` : ""}</T>
            </View>
            <Pressable onPress={() => setRepOpen(true)} disabled={repDone} style={({ pressed }) => [card, { flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.8 : 1 }]}>
              <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.butter }}><Icon name="star" size={19} color={c.ink} /></View>
              <View style={{ flex: 1 }}><T size={15.5} weight="bold" asis>{repDone ? "thanks · we'll be in touch" : `be the campus rep at ${short}`}</T><T size={13} color={c.muted2}>{repDone ? "we read every one of these" : "help us launch it. we pick schools that have one"}</T></View>
              {repDone ? <Icon name="check" size={17} color={c.roseInk} stroke={2.6} /> : <Icon name="chevron" size={15} color={c.muted2} />}
            </Pressable>
          </>
        ) : (
          <>
            <View style={{ gap: 6 }}>
              {refCode && st && !st.open ? <T size={14} weight="bold" color={c.roseInk}>a friend sent you this</T> : null}
              {st?.open ? <T size={32} weight="display" asis>rally is open at {short}</T> : st && st.count > 0 ? (
                <T size={32} weight="display" asis style={{ lineHeight: 36 }}>{st.count} {st.count === 1 ? "student" : "students"} at {short} {st.count === 1 ? "is" : "are"} waiting for rally</T>
              ) : <T size={32} weight="display" asis style={{ lineHeight: 36 }}>{st?.name ? `rally isn't at ${short} yet` : "get rally"}</T>}
              <T size={15} color={c.muted2}>{st?.open ? "sign in with your school email." : st?.name ? "join with your school email. we count you for your school and tell you when it opens." : "enter your school email. if rally is open at your school you go straight in; if it isn't yet, we save your spot and tell you when it opens."}</T>
            </View>
            <Field value={email} onChangeText={setEmail} placeholder="you@school.edu" autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
            {needName ? <Field value={nm} onChangeText={setNm} placeholder="what's your school called?" autoCapitalize="words" maxLength={120} /> : null}
            {/* until we know the school (from the email), don't say "list": most people arriving here are at a school that's already open */}
            <Button label={st?.open ? "sign in" : st?.name ? `join the ${short} list` : "continue"} loading={busy} onPress={st?.open ? () => router.replace(`/sign-in?prefill=${encodeURIComponent(email.trim())}`) : join} />
          </>
        )}

        {/* a look inside while you wait */}
        <View style={{ gap: 10, marginTop: 6 }}>
          <View><T size={20} weight="display">look around while you wait</T><T size={13.5} color={c.muted2} asis>this is rally at RPI, where it started</T></View>
          <ScrollView ref={tourRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} snapToInterval={W * 0.62 + 12} decelerationRate="fast"
            onScroll={(e) => setTour(Math.round(e.nativeEvent.contentOffset.x / (W * 0.62 + 12)))} scrollEventThrottle={32} contentContainerStyle={{ gap: 12, paddingRight: 20 }}>
            {TOUR.map(([img, title, sub]) => (
              <View key={img} style={{ width: W * 0.62, gap: 8 }}>
                <View style={{ borderRadius: 22, overflow: "hidden", borderWidth: 4, borderColor: c.ink, backgroundColor: c.soft }}>
                  <Image source={{ uri: `/tour/${img}.jpg` }} style={{ width: "100%", aspectRatio: 0.5 }} contentFit="cover" />
                </View>
                <T size={15} weight="bold">{title}</T>
                <T size={13} color={c.muted2}>{sub}</T>
              </View>
            ))}
          </ScrollView>
          <Row gap={6} style={{ justifyContent: "center" }}>{TOUR.map((t, i) => <View key={t[0]} style={{ width: i === tour ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === tour ? c.ink : c.line }} />)}</Row>
          <Button kind="soft" label="see what's on at RPI this week" onPress={() => router.push("/visit/rpi")} />
        </View>
        <T size={13} weight="bold" color={c.muted2} center onPress={() => router.push("/sign-in")}>already at a school on rally? sign in</T>
      </View>

      <Sheet open={repOpen} onClose={() => setRepOpen(false)} title={`campus rep at ${short}`} sub="reps help us open their school: pick the first clubs, spread the word, tell us what's broken. it looks good on a resume and you get to shape it.">
        <Field value={repNote} onChangeText={setRepNote} placeholder="why you? clubs you're in, people you know, anything" maxLength={400} multiline />
        <Button label="put my name in" disabled={repNote.trim().length < 10} onPress={async () => {
          const { error } = await supabase.rpc("waitlist_rep", { e: email.trim().toLowerCase(), note: repNote.trim() });
          if (error) { toast(friendlyError(error)); return; }
          setRepDone(true); setRepOpen(false); toast("got it · we'll reach out");
        }} />
      </Sheet>
    </ScrollView>
  );
}
