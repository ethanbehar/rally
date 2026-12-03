import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Button, Field, Screen, Sheet, T, useToast, Row } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MailButton } from "@/components/MailButton";
import { OnItsWay } from "@/components/OnItsWay";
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
    <Screen>
      <View style={{ gap: 14, paddingTop: 40 }}>
        <T size={30} weight="display">what's your school email?</T>
        <T size={14} color={c.muted2}>rally is students only. we'll send you a code.</T>
        <Field value={email} onChangeText={setEmail} placeholder="you@school.edu" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" editable={!sent} />
        {review ? (
          <View style={{ gap: 10 }}>
            <Field value={pass} onChangeText={setPass} placeholder="password" secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" onSubmitEditing={passIn} />
            <Button label="sign in" onPress={passIn} loading={busy} />
          </View>
        ) : sent ? (
          <View style={{ gap: 8 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <T size={13} weight="bold" color={c.muted2}>enter the 6-digit code we sent</T>
              {/* copied the code from the email: one tap puts it in (only the digits are taken) */}
              <Pressable accessibilityRole="button" accessibilityLabel="Paste the code" hitSlop={8} onPress={async () => {
                try { const got = (await Clipboard.getStringAsync()).replace(/\D/g, "").slice(0, 6); if (got.length === 6) verify(got); else toast("copy the 6-digit code from the email first"); }
                catch { toast("press and hold a box to paste instead"); }
              }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: pressed ? c.line : c.soft })}>
                <Icon name="copy" size={12} color={c.ink} /><T size={12.5} weight="bold">paste</T>
              </Pressable>
            </Row>
            {sentAt ? <OnItsWay sentAt={sentAt} now={now} /> : <T size={12.5} color={c.muted2}>not there in a minute? check your junk folder</T>}
            {/* six squares, one per digit. a single real text box lies invisibly over all of them, so typing,
                pasting and the phone's "from messages / mail" code suggestion all still work */}
            <View style={{ height: 58 }}>
              <View pointerEvents="none" style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}>
                {[0, 1, 2, 3, 4, 5].map((k) => {
                  const here = codeFocus && k === Math.min(code.length, 5);
                  return (
                    <View key={k} style={{ flex: 1, maxWidth: 54, height: 58, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.card, borderWidth: here ? 2 : 1, borderColor: here ? c.ink : code[k] ? c.muted : c.line }}>
                      <T size={26} weight="display">{code[k] ?? ""}</T>
                    </View>
                  );
                })}
              </View>
              <TextInput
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
            {fromLink && code.length === 6 ? <Button label="sign in" loading={busy} onPress={() => verify(code)} /> : null}
            <MailButton email={email} />
            <Pressable accessibilityRole="button" accessibilityLabel={wait ? `Resend the code in ${wait} seconds` : "Resend the code"} disabled={!!wait || busy} onPress={resend} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }], flexDirection: "row", gap: 6, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              {justSent ? <Icon name="check" size={14} color={c.ink} stroke={2.8} /> : null}
              <T size={14} weight="bold" color={justSent ? c.ink : wait ? c.muted : c.ink}>{justSent ? "new code on its way" : wait ? `didn't get it? resend in 0:${String(wait).padStart(2, "0")}` : "didn't get it? send a new code"}</T>
            </Pressable>
            <Pressable onPress={() => { setSent(false); setCode(""); AsyncStorage.removeItem(PENDING).catch(() => {}); }}><T size={13} weight="bold" color={c.muted2}>wrong email?</T></Pressable>
          </View>
        ) : (
          <Button label="send code" onPress={() => send()} loading={busy} />
        )}
        <T size={12.5} color={c.muted2}>
          by continuing you confirm you're 18 or older and agree to the{" "}
          <T size={12.5} weight="bold" color={c.muted2} style={{ textDecorationLine: "underline" }} onPress={() => router.push("/terms")}>terms</T> and{" "}
          <T size={12.5} weight="bold" color={c.muted2} style={{ textDecorationLine: "underline" }} onPress={() => router.push("/privacy")}>privacy policy</T>.
        </T>
      </View>
      {!sent ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/visit")} style={({ pressed }) => ({ marginTop: 28, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
          <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.blue }}><Icon name="compass" size={19} color={c.ink} /></View>
          <View style={{ flex: 1 }}><T size={15} weight="bold">not a student?</T><T size={13} color={c.muted2}>visiting, admitted or a parent: see what's on at a campus, no account needed</T></View>
          <Icon name="chevron" size={15} color={c.muted2} />
        </Pressable>
      ) : null}
    </Screen>
  );
}
