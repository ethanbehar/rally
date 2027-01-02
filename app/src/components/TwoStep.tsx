// Two-step sign-in for rally's team. Admin and moderator powers only switch on once this session has passed a code
// from an authenticator app. The first time it adds rally to the phone's authenticator (or hands over the key to
// paste in); after that it just asks for the 6-digit code.
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Linking, Platform, TextInput, View } from "react-native";
import { QR } from "@/components/QR";
import { Button, Loading, T, useToast } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

type Setup = { id: string; qr: string; secret: string; uri: string };

export function TwoStep({ role }: { role: "admin" | "mod" }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [factor, setFactor] = useState<string | null>(null);   // a verified app, already set up
  const [setup, setSetup] = useState<Setup | null>(null);       // a new one being set up
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // a computer has no authenticator app to open (the link went to a blank page, Jan 1): it shows a code to scan instead.
  // a phone can't scan its own screen, so there it's the button, with the code behind a tap
  const [phone] = useState(() => Platform.OS !== "web" || (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches));
  const [showQR, setShowQR] = useState(!phone);
  const [os] = useState<"ios" | "android">(() => (Platform.OS === "android" || (typeof navigator !== "undefined" && /android/i.test(navigator.userAgent ?? "")) ? "android" : "ios"));
  const [hint, setHint] = useState(false);
  const copy = async () => { await Clipboard.setStringAsync(setup!.secret); };
  // in this tab, never a new one: if nothing opens, you're still here
  const go = (to: string) => { if (Platform.OS === "web") { location.href = to; return; } Linking.openURL(to).catch(() => toast("that app didn't open · copy the key instead")); };
  // each app by name (Jan 2). an iPhone hands a plain otpauth link to whichever app is set for codes, so Passwords is asked for by its own.
  // Android can name the app, and goes to its Play page when it isn't there. Google's iPhone app only opens, so the key's copied for it first
  const google = async () => {
    if (os === "android") { go(`${setup!.uri.replace(/^otpauth:/, "intent:").replace(/#.*$/, "")}#Intent;scheme=otpauth;package=com.google.android.apps.authenticator2;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2")};end`); return; }
    try { await copy(); } catch { /* the key's still a tap away */ }
    setHint(true); go("googleauthenticator://");
  };
  const apps: [string, () => void][] = os === "android" ? [["open google authenticator", google], ["open another app", () => go(setup!.uri)]] : [["open passwords", () => go(setup!.uri.replace(/^otpauth:/, "apple-otpauth:"))], ["open google authenticator", google]];

  useEffect(() => {
    (async () => {
      try {
        const f = await supabase.auth.mfa.listFactors();
        const ok = (f.data?.totp ?? []).find((x) => x.status === "verified");
        if (ok) { setFactor(ok.id); return; }
        // clear half-finished setups, then start a fresh one
        for (const x of (f.data?.all ?? []).filter((x) => x.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: x.id });
        const e = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `rally ${Date.now()}`, issuer: "rally" } as never);
        if (e.error) throw e.error;
        const t = (e.data).totp;
        setSetup({ id: (e.data).id, qr: t.qr_code, secret: t.secret, uri: t.uri });
      } catch (err: any) { toast(err?.message ?? "couldn't start two-step sign-in"); }
      finally { setReady(true); }
    })();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const verify = async () => {
    const id = factor ?? setup?.id;
    if (!id || code.length !== 6) return;
    setBusy(true);
    try {
      const r = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code });
      if (r.error) throw r.error;
      await supabase.auth.refreshSession();
      await qc.invalidateQueries({ queryKey: ["myRole"] });
      await qc.invalidateQueries({ queryKey: ["isAdmin"] });
      qc.invalidateQueries();
      toast(setup ? "two-step sign-in is on" : "you're in");
    } catch (err: any) { setCode(""); toast(/invalid|expired/i.test(err?.message ?? "") ? "that code didn't work · try the newest one" : err?.message ?? "that didn't work"); }
    finally { setBusy(false); }
  };

  if (!ready) return <Loading />;
  const what = role === "admin" ? "admin" : "moderator";
  // short, with the code box near the top so the keyboard never covers it
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <T size={20} weight="display">{setup ? "turn on two-step sign-in" : "enter your code"}</T>
        <T size={13.5} color={c.muted2}>{setup ? `${what} tools need a code from an authenticator app.` : "the 6-digit code from your authenticator app."}</T>
      </View>
      {setup ? (
        <>
          {showQR ? (
            <View style={{ alignItems: "center", gap: 10, paddingVertical: 4 }}>
              <View accessibilityLabel="QR code for your authenticator app" style={{ padding: 14, borderRadius: rad.lg, backgroundColor: "#fff", borderWidth: 1, borderColor: c.div }}><QR value={setup.uri} size={190} /></View>
              {/* an Android camera only offers to copy what's in it: it has to be scanned from inside the app */}
              <View style={{ gap: 6, alignSelf: "stretch" }}>
                <T size={14} color={c.muted2} center><T size={14} weight="bold">iphone passwords</T> · point your camera at it</T>
                <T size={14} color={c.muted2} center><T size={14} weight="bold">google authenticator</T> · open the app, press +, scan it there</T>
              </View>
            </View>
          ) : null}
          {phone ? apps.map(([label, onPress], n) => <Button key={label} kind={n ? "soft" : undefined} label={label} onPress={onPress} />) : null}
          {hint ? <T size={14} color={c.muted2} center>your key is copied. press +, then "enter a setup key", and paste it</T> : null}
          <Button small kind="soft" label="copy the key" onPress={async () => { await copy(); toast("key copied · paste it into your app"); }} />
          {!showQR ? <T size={13} weight="bold" color={c.muted2} onPress={() => setShowQR(true)}>app on another phone? show a qr code</T> : null}
        </>
      ) : null}
      <View style={{ height: 56, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, justifyContent: "center", paddingHorizontal: 16 }}>
        <TextInput maxFontSizeMultiplier={1.3} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" placeholderTextColor={c.ph} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} onSubmitEditing={verify}
          style={{ fontSize: 22, letterSpacing: 6, color: c.ink, fontFamily: fonts.bodyBold ?? fonts.body, textAlign: "center", outlineStyle: "none" } as object} />
      </View>
      <Button label={busy ? "checking…" : setup ? "turn it on" : "continue"} disabled={busy || code.length !== 6} onPress={verify} />
    </View>
  );
}
