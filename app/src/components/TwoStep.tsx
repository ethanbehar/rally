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
  // in this tab, never a new one: if nothing opens, you're still here
  const open = () => { if (Platform.OS === "web") { location.href = setup!.uri; return; } Linking.openURL(setup!.uri).catch(() => toast("no authenticator app opened · copy the key instead")); };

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
              <T size={13.5} color={c.muted2} center>scan it with your authenticator app, then type the code it shows</T>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {phone ? <Button small label="add to my authenticator" style={{ flex: 1.3 }} onPress={open} /> : null}
            <Button small kind="soft" label="copy the key" style={{ flex: 1 }} onPress={async () => { await Clipboard.setStringAsync(setup.secret); toast("key copied · paste it into your app"); }} />
          </View>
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
