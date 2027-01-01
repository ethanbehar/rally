import { schoolKey } from "@/lib/schoolKey";
import { pendingClaim } from "@/lib/nextPage";
import { PageHead } from "@/components/site/PageHead";
import { Rise } from "@/components/site/motion";
import { Go, SiteShell } from "@/components/site/SiteChrome";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Field, Loading, Logo, Row, Sheet, T, useToast } from "@/components/ui";
import { friendlyError, supabase } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { TOUR } from "@/lib/tour";

const SAVED = "rally.waitlist";
const JOIN_CSS = `
.rs .pagehead.jn { padding-bottom: 104px; } .rs .pagehead.jn h1 { font-size: clamp(56px, 17vw, 148px); }
.jcard { margin-top: 32px; max-width: 460px; padding: 20px; background: #fffdf6; color: var(--ink); box-shadow: 0 14px 30px rgba(35,8,18,.35); rotate: -.8deg; display: grid; gap: 12px; }
.jcard form, .rep { display: grid; gap: 12px; } .rep { margin-top: 20px; max-width: 460px; }
.rs .jcard .btn { height: 54px; font-size: 17px; width: 100%; }
.jcard b { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 27px; letter-spacing: -.03em; line-height: 1; } .jcard small { color: #6b5d55; overflow-wrap: anywhere; }
.rs .btn:disabled { opacity: .5; }
`;
type Status = { key: string; name: string | null; count: number; position?: number; open?: boolean; code?: string; brought?: number ; /** a school rally runs that isn't letting new people in yet (before launch) */ soon?: boolean; short?: string | null };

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
  const tourRef = useRef<import("react").ComponentRef<typeof ScrollView>>(null);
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
          const r = (await supabase.rpc("email_check", { e, claim: await pendingClaim() })).data;
          if (r?.state === "open") { router.replace(`/sign-in?prefill=${encodeURIComponent(e)}`); return; }
          if (r?.state === "waitlist") {
            setSt({ key: r.key, name: r.name, count: r.count, soon: !!r.closed, short: r.short });
            if (r.joined) {
              const m = (await supabase.rpc("waitlist_me", { e })).data;
              if (m) { setSt({ key: m.key, name: m.name, count: m.count, position: m.position, code: m.code, brought: m.brought, soon: !!r.closed, short: r.short }); setRepDone(!!m.rep); }
              setJoined(true);
            } else if (r.closed && p.email) {
              // they just typed this email to sign up at a school that isn't open yet: they're on its list, no second step
              const j = (await supabase.rpc("join_waitlist", { e, nm: null, r: refCode || null })).data;
              if (j) { setSt({ key: j.key, name: j.name, count: j.count, position: j.position, code: j.code, brought: j.brought, soon: true, short: r.short }); setJoined(true); AsyncStorage.setItem(SAVED, JSON.stringify({ email: e })).catch(() => {}); }
            } else if (!r.name) setNeedName(true);
          }
        } else if (refCode) {
          const r = (await supabase.rpc("ref_info", { code: refCode })).data;
          // a friend's link: their school's list if they're waiting; if they're already on rally we don't know your school yet
          if (r?.key) setSt({ key: r.key, name: r.name, count: r.count ?? 0 });
        } else if (p.school) {
          const r = (await supabase.rpc("waitlist_count", { k: p.school })).data;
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
      const chk = (await supabase.rpc("email_check", { e, claim: await pendingClaim() })).data;
      if (chk?.state === "open") { router.replace(`/sign-in?prefill=${encodeURIComponent(e)}`); return; }
      if (chk?.state !== "waitlist") { toast("use your school email so we count you for your school"); return; }
      if (!chk.name && nm.trim().length < 2) { setSt({ key: chk.key, name: null, count: chk.count }); setNeedName(true); return; }
      const { data, error } = await supabase.rpc("join_waitlist", { e, nm: nm.trim() || null, r: refCode || null });
      if (error) throw error;
      const r = data;
      setSt({ key: r.key, name: r.name, count: r.count, position: r.position, code: r.code, brought: r.brought, soon: !!chk.closed, short: chk.short }); setJoined(true); setNeedName(false);
      AsyncStorage.setItem(SAVED, JSON.stringify({ email: e })).catch(() => {});
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };

  // looking around goes to your own school once your email says which it is, and to the list of schools until then:
  // never to one campus by name, since people arrive here from all of them (Dec 31)
  const mine = st?.short && (st.soon || st.open) ? st.short : null;
  const look = mine ? `/visit/${schoolKey(mine)}` : "/visit";
  const short = st?.short ?? (st?.name ?? "your school").replace(/^(the )?university of /i, "").replace(/ university$/i, "");
  // your own link: whoever joins through it counts as someone you brought
  const link = st?.code ? `https://rallyu.app/join?r=${st.code}` : st ? `https://rallyu.app/join?school=${encodeURIComponent(st.key)}` : "https://rallyu.app";
  const share = async () => {
    const msg = st?.soon ? `rally is about to open at ${short}: the campus app for events, clubs and friends. get on the list for the first day: ${link}`
      : `${st?.count ?? ""} of us at ${short} are waiting for rally, the campus app for events, clubs and friends. join the list so it opens here: ${link}`;
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.share) await navigator.share({ text: msg });
      else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied · paste it in your group chats"); }
      else await Share.share({ message: msg });
      if (email) supabase.rpc("waitlist_shared", { e: email }).then(() => {}, () => {});
    } catch { /* closed the share sheet */ }
  };

  const signIn = () => router.replace(`/sign-in?prefill=${encodeURIComponent(email.trim())}`);
  const sendRep = async () => {
    const { error } = await supabase.rpc("waitlist_rep", { e: email.trim().toLowerCase(), note: repNote.trim() });
    if (error) { toast(friendlyError(error)); return; }
    setRepDone(true); setRepOpen(false); toast("got it · we'll reach out");
  };

  // on the website it's a page like the others: the wall, and a card on it with the one thing to do
  if (Platform.OS === "web") {
    const many = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;
    const says = loading ? "come on in." : joined && st ? "you're on the list." : st?.soon ? `almost open at ${short}.` : st?.open ? `it's open at ${short}.` : refCode && st ? "a friend sent you." : st?.name ? "not there yet." : "come on in.";
    const lead = joined && st?.soon ? `rally isn't open at ${short} yet${st.position ? `. you're number ${st.position} on the list` : ""}. we'll email ${email || "you"} the day it opens.`
      : !joined && st?.soon ? `rally isn't letting new people in at ${short} yet. leave your email and we'll tell you the day it opens.`
      : joined && st ? `${many(st.count)} at ${short} ${st.count === 1 ? "is" : "are"} waiting${st.position ? `. you're number ${st.position}` : ""}. we'll email you the day it opens.`
      : st?.open ? "sign in with your school email." : st?.name ? (st.count > 0 ? `${many(st.count)} at ${short} ${st.count === 1 ? "is" : "are"} waiting. add yourself and we'll tell you when it opens.` : `be the first name on the list at ${short}.`)
      : "your school email is the key. open at your school? you're in. not yet? we save your spot.";
    return (
      <>
        <PageHead title="Join rally" desc="Sign in to rally with your school email. Students only, at RPI and NYU." path="/join" />
        <SiteShell tone="ox" head={
          <header className="pagehead jn"><h1 key={says}><Rise>{says}</Rise></h1><p>{lead}</p>
            <div className="jcard" aria-busy={loading}>
              {joined && st ? (<>
                <b>{st.soon ? "bring your people" : "bring it here faster"}</b>
                <span>{st.soon ? "it's better on day one with your friends and your clubs already on the list." : "the longest lists open first. one group chat goes a long way."}</span>
                <button type="button" className="btn" onClick={share}>share your link</button>
                <small data-selectable="1">{link.replace("https://", "")}{st.brought ? ` · ${st.brought} joined through you` : ""}</small>
              </>) : st?.open ? <button type="button" className="btn" onClick={signIn}>sign in</button> : (
                <form onSubmit={(e) => { e.preventDefault(); if (!busy) void join(); }}>
                  <input className="field" type="email" aria-label="Your school email" placeholder="you@school.edu" autoCapitalize="none" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  {needName ? <input className="field" aria-label="Your school's name" placeholder="what's your school called?" maxLength={120} value={nm} onChange={(e) => setNm(e.target.value)} /> : null}
                  <button className="btn" type="submit" disabled={busy}>{busy ? "one second" : st?.name ? "save my spot" : "continue"}</button>
                </form>
              )}
            </div>
          </header>}>
          <style dangerouslySetInnerHTML={{ __html: JOIN_CSS }} />
          <div className="wrap page">
            {joined && st && !st.soon ? (
              <section className="bl">
                <h2>{repDone ? "thanks. we'll be in touch." : `help open ${short}`}</h2>
                <div>
                  <p>{repDone ? "we read every one of these." : "we pick schools that have a campus rep: someone who knows the clubs, spreads the word and tells us what's broken."}</p>
                  {repDone ? null : repOpen ? (
                    <form className="rep" onSubmit={(e) => { e.preventDefault(); void sendRep(); }}>
                      <textarea className="field" rows={4} maxLength={400} aria-label="Why you?" placeholder="why you? clubs you're in, people you know, anything" value={repNote} onChange={(e) => setRepNote(e.target.value)} />
                      <button className="btn" type="submit" disabled={repNote.trim().length < 10}>put my name in</button>
                    </form>
                  ) : <p style={{ marginTop: 20 }}><button type="button" className="btn" onClick={() => setRepOpen(true)}>that's me</button></p>}
                </div>
              </section>
            ) : null}
            <ul className="rows0">
              {([[look, "look around first", mine ? `what's on at ${mine}` : "pick a school, no account needed"], [mine ? `/clubs/${schoolKey(mine)}` : "/clubs", "see the clubs", mine ? `every one at ${mine}` : "every one, by school"], ["/sign-in", "sign in", "already at a school on rally"]] as [string, string, string][]).map(([to, t, b]) => (
                <li key={to}><Go to={to}><b>{t}</b><span>{b}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></Go></li>
              ))}
            </ul>
          </div>
        </SiteShell>
      </>
    );
  }

  const card = { borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 16, gap: 8 } as const;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 54, paddingBottom: 90 }} keyboardShouldPersistTaps="handled">
      <PageHead title="Join rally" desc="Sign in to rally with your school email. Students only, at RPI and NYU." path="/join" />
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
              <Button label="share your link" icon="share" onPress={share} />
              <T size={12.5} color={c.pinkInk} asis>{link.replace("https://", "")}{st.brought ? ` · ${st.brought} joined through you` : ""}</T>
            </View>
            <Pressable onPress={() => setRepOpen(true)} disabled={repDone} style={({ pressed }) => [card, { flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.8 : 1 }]}>
              <View style={{ width: 42, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: c.butter }}><Icon name="star" size={19} color={c.ink} /></View>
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
              <T size={15} color={c.muted2}>{st?.open ? "sign in with your school email." : st?.name ? "join with your school email. we'll tell you when your school opens." : "enter your school email. open at your school? you're in. not yet? we save your spot."}</T>
            </View>
            <Field value={email} onChangeText={setEmail} placeholder="you@school.edu" autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
            {needName ? <Field value={nm} onChangeText={setNm} placeholder="what's your school called?" autoCapitalize="words" maxLength={120} /> : null}
            {/* until we know the school (from the email), don't say "list": most people arriving here are at a school that's already open */}
            <Button label={st?.open ? "sign in" : st?.name ? `join the ${short} list` : "continue"} loading={busy} onPress={st?.open ? () => router.replace(`/sign-in?prefill=${encodeURIComponent(email.trim())}`) : join} />
          </>
        )}

        {/* a look inside while you wait */}
        <View style={{ gap: 10, marginTop: 6 }}>
          <View><T size={20} weight="display">look around while you wait</T><T size={13.5} color={c.muted2} asis>a look inside the app</T></View>
          <ScrollView ref={tourRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} snapToInterval={W * 0.62 + 12} decelerationRate="fast"
            onScroll={(e) => setTour(Math.round(e.nativeEvent.contentOffset.x / (W * 0.62 + 12)))} scrollEventThrottle={32} contentContainerStyle={{ gap: 12, paddingRight: 20 }}>
            {TOUR.map(([img, title, sub]) => (
              <View key={img} style={{ width: W * 0.62, gap: 8 }}>
                <View style={{ borderRadius: rad.xl, overflow: "hidden", borderWidth: 4, borderColor: c.ink, backgroundColor: c.soft }}>
                  <Image source={{ uri: `/tour/${img}.jpg` }} style={{ width: "100%", aspectRatio: 0.5 }} contentFit="cover" />
                </View>
                <T size={15} weight="bold">{title}</T>
                <T size={13} color={c.muted2}>{sub}</T>
              </View>
            ))}
          </ScrollView>
          <Row gap={6} style={{ justifyContent: "center" }}>{TOUR.map((t, i) => <View key={t[0]} style={{ width: i === tour ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === tour ? c.ink : c.line }} />)}</Row>
          <Button kind="soft" label={mine ? `see what's on at ${mine}` : "pick a school to look at"} onPress={() => router.push(look as never)} />
        </View>
        <T size={13} weight="bold" color={c.muted2} center onPress={() => router.push("/sign-in")}>already at a school on rally? sign in</T>
      </View>

      <Sheet open={repOpen} onClose={() => setRepOpen(false)} title={`campus rep at ${short}`} sub="pick the first clubs, spread the word, tell us what's broken. good on a resume, too.">
        <Field value={repNote} onChangeText={setRepNote} placeholder="why you? clubs you're in, people you know, anything" maxLength={400} multiline />
        <Button label="put my name in" disabled={repNote.trim().length < 10} onPress={sendRep} />
      </Sheet>
    </ScrollView>
  );
}
