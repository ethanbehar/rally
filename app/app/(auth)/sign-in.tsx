import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Field, Screen, Sheet, T, useToast, Row, BANNERS, Logo } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MailButton } from "@/components/MailButton";
import { OnItsWay } from "@/components/OnItsWay";
import { TOUR } from "@/lib/tour";
import * as Clipboard from "expo-clipboard";

const PENDING = "rally.pendingSignIn";

/** School email → 6-digit code. Only school emails get in (enforced on the server too). */
const REVIEW = "review@rallyu.app";

export default function SignIn() {
  const c = useColors();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [codeFocus, setCodeFocus] = useState(false);
  // land in the code boxes as soon as the step appears, so the digits can be typed without a tap first
  const codeBox = useRef<TextInput>(null);
  useEffect(() => { if (sent) { const t = setTimeout(() => codeBox.current?.focus(), 250); return () => clearTimeout(t); } }, [sent]);
  // when the last code went out: "resend" waits a minute after it, counting down, so a slow email isn't chased by a
  // second one (which also makes the first code stop working)
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const wait = Math.max(0, 60 - Math.floor((now - sentAt) / 1000));
  useEffect(() => { if (!sent || (!wait && now - sentAt > 32_000)) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [sent, wait > 0, now - sentAt > 32_000]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [fromLink, setFromLink] = useState(false);
  // the "open rally" button in the email lands here with the address and code already filled in
  const emailNow = email;
  const insets = useSafeAreaInsets();
  const shadow = { textShadowColor: "rgba(60,40,30,0.35)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } } as const;
  // the frosted box the app's search bars use
  const glass = { height: 50, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: "#140e0a", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 2 } } as const;
  const link = useLocalSearchParams<{ email?: string; code?: string; prefill?: string }>();
  // arriving from "get rally" with the email already typed and checked: send the code straight away, rather than
  // asking for the same email a second time (the review address signs in with a password, so it just fills in)
  const prefilled = useRef(false);
  useEffect(() => {
    const e = (link.prefill ?? "").trim().toLowerCase();
    if (!e || link.email || prefilled.current) return;
    prefilled.current = true;
    setEmail(e);
    if (e !== REVIEW && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)) void send(e);
  }, [link.prefill]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const e = (link.email ?? "").trim().toLowerCase();
    const k = (link.code ?? "").replace(/\D/g, "").slice(0, 6);
    if (!e) return;
    setEmail(e); setSent(true);
    // fill the code in but wait for a tap. school mail filters open every link in an email to scan it,
    // and signing in automatically would let the scanner use up the code before the student gets there.
    if (k.length === 6) { setCode(k); setFromLink(true); }
  }, [link.email, link.code]);   // eslint-disable-line react-hooks/exhaustive-deps

  // going to your mail app and back can restart the app; if a code was sent in the last 15 minutes, pick up at the code step
  useEffect(() => {
    if (link.email) return;
    AsyncStorage.getItem(PENDING).then((v) => {
      if (!v) return;
      try { const p = JSON.parse(v); if (p.email && Date.now() - p.at < 15 * 60_000) { setEmail(p.email); setSent(true); setSentAt(p.at); setNow(Date.now()); } else AsyncStorage.removeItem(PENDING).catch(() => {}); } catch { /* ignore a bad save */ }
    }).catch(() => {});
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // store reviewers can't read a school inbox, so their one address signs in with a password instead
  const review = email.trim().toLowerCase() === REVIEW;
  const [pass, setPass] = useState("");
  const passIn = async () => {
    if (!pass) return;
    setBusy(true);
    try { await api.signInPassword(email, pass); } catch { toast("that password didn't work"); } finally { setBusy(false); }
  };

  const send = async (to?: string) => {
    const email = (to ?? emailNow).trim();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim())) { toast("that doesn't look like an email"); return; }
    setBusy(true);
    // a school that isn't on rally yet goes to its waitlist instead of an error
    try { const chk = (await supabase.rpc("email_check", { e: email.trim().toLowerCase() })).data as { state?: string } | null; if (chk?.state === "waitlist") { setBusy(false); router.push(`/join?email=${encodeURIComponent(email.trim().toLowerCase())}`); return; } } catch { /* fall through to the normal sign-in */ }
    try { await api.sendCode(email); setSent(true); setSentAt(Date.now()); setNow(Date.now()); setCode(""); AsyncStorage.setItem(PENDING, JSON.stringify({ email: email.trim().toLowerCase(), at: Date.now() })).catch(() => {}); }
    catch (e) { toast(friendlyError(e)); }
    finally { setBusy(false); }
  };
  // "send a new code": answers the tap at once (the countdown restarts and the button says so) and sends in the
  // background, rather than sitting still for a second while the request goes out
  const [justSent, setJustSent] = useState(false);
  const resend = () => {
    const e = email.trim().toLowerCase(), was = sentAt;
    setSentAt(Date.now()); setNow(Date.now()); setCode(""); setJustSent(true);
    setTimeout(() => setJustSent(false), 2500);
    AsyncStorage.setItem(PENDING, JSON.stringify({ email: e, at: Date.now() })).catch(() => {});
    api.sendCode(e).catch((err) => { setJustSent(false); setSentAt(was); toast(friendlyError(err)); });
  };
  const verify = async (v: string) => {
    setCode(v);
    if (v.length !== 6) return;
    setBusy(true);
    try { await api.verifyCode(email, v); AsyncStorage.removeItem(PENDING).catch(() => {}); } catch (e) { toast("that code didn't work · try again"); setCode(""); } finally { setBusy(false); }
  };

  return (
    // the same look as the app's own tabs: a campus photo across the top with the goose and "rally" on it, and the
    // step you're on in a cream card that rises over it
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ height: 250 + insets.top }}>
          <Image source={BANNERS.campus} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
          <LinearGradient colors={["rgba(30,20,15,0.42)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.25)"]} locations={[0, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ width: "100%", maxWidth: 520, alignSelf: "center", paddingTop: Math.max(insets.top - 12, 6) + 8, paddingHorizontal: 16 }}>
            <Row gap={10}>
              <Logo height={42} />
              <View>
                <T size={30} weight="display" color="#fffdf6" style={shadow}>rally</T>
                <T size={12.5} color="rgba(255,253,246,0.9)" style={shadow}>your campus, all in one place</T>
              </View>
            </Row>
          </View>
        </View>
        <View style={{ flex: 1, marginTop: -64, width: "100%", maxWidth: 520, alignSelf: "center", backgroundColor: c.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingTop: 24, paddingBottom: 32 + insets.bottom, gap: 14, shadowColor: "#28140a", shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } }}>
          {!sent || review ? (
            <>
              <View style={{ gap: 4 }}>
                <T size={26} weight="display">what's your school email?</T>
                <T size={14} color={c.muted2}>rally is students only. we'll send you a code.</T>
              </View>
              <View style={glass}>
                <Icon name="chat" size={17} color={c.muted2} />
                <TextInput value={email} onChangeText={setEmail} placeholder="you@school.edu" placeholderTextColor={c.ph} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" onSubmitEditing={() => (review ? undefined : send())} returnKeyType="go" style={{ flex: 1, minWidth: 0, height: 50, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              </View>
              {review ? (
                <>
                  <View style={glass}>
                    <Icon name="lock" size={16} color={c.muted2} />
                    <TextInput value={pass} onChangeText={setPass} placeholder="password" placeholderTextColor={c.ph} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" onSubmitEditing={passIn} style={{ flex: 1, minWidth: 0, height: 50, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
                  </View>
                  <Button label="sign in" onPress={passIn} loading={busy} />
                </>
              ) : <Button label="send code" onPress={() => send()} loading={busy} />}
              <T size={12} color={c.muted2}>
                by continuing you confirm you're 18 or older and agree to the{" "}
                <T size={12} weight="bold" color={c.muted2} style={{ textDecorationLine: "underline" }} onPress={() => router.push("/terms")}>terms</T> and{" "}
                <T size={12} weight="bold" color={c.muted2} style={{ textDecorationLine: "underline" }} onPress={() => router.push("/privacy")}>privacy policy</T>.
              </T>
              <Pressable accessibilityRole="link" onPress={() => router.push("/visit")} style={({ pressed }) => ({ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
                <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.blue }}><Icon name="compass" size={17} color={c.ink} /></View>
                <View style={{ flex: 1 }}><T size={14.5} weight="bold">not a student?</T><T size={12.5} color={c.muted2}>visiting, admitted or a parent: see what's on, no account needed</T></View>
                <Icon name="chevron" size={14} color={c.muted2} />
              </Pressable>
            </>
          ) : (
            <>
              <View style={{ gap: 4 }}>
                <T size={26} weight="display">check your email</T>
                <T size={14} color={c.muted2} asis>we sent a 6-digit code to <T size={14} weight="bold" asis>{email}</T>  <T size={13.5} weight="bold" color={c.roseInk} onPress={() => { setSent(false); setCode(""); AsyncStorage.removeItem(PENDING).catch(() => {}); }}>change</T></T>
              </View>
              {/* six squares, one per digit. a single real text box lies invisibly over all of them, so typing,
                  pasting and the phone's "from messages / mail" code suggestion all still work */}
              <View style={{ height: 60 }}>
                <View pointerEvents="none" style={{ flexDirection: "row", gap: 8 }}>
                  {[0, 1, 2, 3, 4, 5].map((k) => {
                    const here = codeFocus && k === Math.min(code.length, 5);
                    return (
                      <View key={k} style={{ flex: 1, height: 60, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.card, borderWidth: here ? 2 : 1, borderColor: here ? c.ink : code[k] ? c.muted : c.line }}>
                        <T size={26} weight="display">{code[k] ?? ""}</T>
                      </View>
                    );
                  })}
                </View>
                <TextInput
                  ref={codeBox}
                  accessibilityLabel="6-digit code"
                  value={code}
                  onChangeText={(v) => verify(v.replace(/\D/g, "").slice(0, 6))}
                  onFocus={() => setCodeFocus(true)} onBlur={() => setCodeFocus(false)}
                  keyboardType="number-pad" inputMode="numeric"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  autoFocus caretHidden maxLength={6}
                  style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, fontSize: 16, color: "transparent" }}
                />
              </View>
              {sentAt ? <OnItsWay sentAt={sentAt} now={now} /> : null}
              {fromLink && code.length === 6 ? <Button label="sign in" loading={busy} onPress={() => verify(code)} /> : null}
              {/* the two things you might do next, side by side, in the same pills the app's cards use */}
              <Row gap={8}>
                <View style={{ flex: 1 }}><MailButton email={email} slim /></View>
                <Pressable accessibilityRole="button" accessibilityLabel="Paste the code" onPress={async () => {
                  try { const got = (await Clipboard.getStringAsync()).replace(/\D/g, "").slice(0, 6); if (got.length === 6) verify(got); else toast("copy the 6-digit code from the email first"); }
                  catch { toast("press and hold a box to paste instead"); }
                }} style={({ pressed }) => ({ height: 46, paddingHorizontal: 16, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
                  <Icon name="copy" size={15} color={c.ink} /><T size={14.5} weight="bold">paste</T>
                </Pressable>
              </Row>
              <Pressable accessibilityRole="button" accessibilityLabel={wait ? `Resend the code in ${wait} seconds` : "Resend the code"} disabled={!!wait || busy} onPress={resend} hitSlop={8} style={({ pressed }) => ({ alignSelf: "center", transform: [{ scale: pressed ? 0.96 : 1 }], flexDirection: "row", gap: 6, height: 32, alignItems: "center", opacity: pressed ? 0.6 : 1 })}>
                {justSent ? <Icon name="check" size={13} color={c.ink} stroke={2.8} /> : null}
                <T size={13.5} weight="bold" color={justSent ? c.ink : wait ? c.muted : c.ink}>{justSent ? "new code on its way" : wait ? `didn't get it? resend in 0:${String(wait).padStart(2, "0")}` : "didn't get it? send a new code"}</T>
              </Pressable>
              {/* something to look at for the half minute the email takes */}
              <View style={{ gap: 10, marginTop: 10 }}>
                <T size={17} weight="display">look around while you wait</T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
                  {TOUR.map(([img, title]) => (
                    <View key={img} style={{ width: 150, gap: 6 }}>
                      <View style={{ borderRadius: 18, overflow: "hidden", borderWidth: 3, borderColor: c.ink, backgroundColor: c.soft }}>
                        <Image source={{ uri: `/tour/${img}.jpg` }} style={{ width: "100%", aspectRatio: 0.5 }} contentFit="cover" />
                      </View>
                      <T size={12.5} weight="bold">{title}</T>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
