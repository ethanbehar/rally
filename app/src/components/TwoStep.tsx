// Two-step sign-in for rally's team. Admin and moderator powers only switch on once this session has passed a code
// from an authenticator app (Google Authenticator, 1Password, Authy, the iPhone's own Passwords app). The first
// time it sets the app up; after that it just asks for the 6-digit code.
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Image, Linking, Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Loading, T, useToast } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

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
        const t = (e.data as any).totp;
        setSetup({ id: (e.data as any).id, qr: t.qr_code, secret: t.secret, uri: t.uri });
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
  return (
    <View style={{ gap: 14 }}>
      <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 8 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="lock" size={18} color={c.bg} /></View>
        <T size={20} weight="display">{setup ? "set up two-step sign-in" : "enter your code"}</T>
        <T size={13.5} color={c.muted2} style={{ lineHeight: 19 }}>
          {setup
            ? `${what} tools need a second step, so someone who gets into your email still can't use them. add rally to an authenticator app (google authenticator, 1password, authy or the iphone's passwords app), then type the 6-digit code it shows.`
            : `${what} tools need the 6-digit code from your authenticator app, once each time you sign in.`}
        </T>
      </View>

      {setup ? (
        <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 12, alignItems: "center" }}>
          {/* on a computer, scan this with your phone. on the phone itself, open it in the app or copy the key */}
          {Platform.OS === "web" ? <img src={setup.qr} alt="Setup code to scan" style={{ width: 168, height: 168, borderRadius: 12, background: "#fff", padding: 8 }} /> : <Image source={{ uri: setup.qr }} style={{ width: 168, height: 168 }} />}
          <View style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
            <Button small kind="soft" label="open in my app" style={{ flex: 1 }} onPress={() => Linking.openURL(setup.uri).catch(() => toast("no authenticator app opened · copy the key instead"))} />
            <Button small kind="soft" label="copy the key" style={{ flex: 1 }} onPress={async () => { await Clipboard.setStringAsync(setup.secret); toast("key copied · paste it into your app"); }} />
          </View>
          <T size={11.5} color={c.muted2} asis center>{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</T>
        </View>
      ) : null}

      <View style={{ height: 56, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, justifyContent: "center", paddingHorizontal: 16 }}>
        <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" placeholderTextColor={c.ph} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} onSubmitEditing={verify}
          style={{ fontSize: 22, letterSpacing: 6, color: c.ink, fontFamily: fonts.bodyBold ?? fonts.body, textAlign: "center", outlineStyle: "none" } as object} />
      </View>
      <Button label={busy ? "checking…" : setup ? "turn it on" : "continue"} disabled={busy || code.length !== 6} onPress={verify} />
    </View>
  );
}
