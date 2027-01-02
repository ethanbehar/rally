// "i run this club": the same popup as proving you're an RA. What you do in it, a screenshot, and the rally team says yes in
// the app. It never hands the page over by itself. They're signed in, so the name and school email come from their account.
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import { clubAsk } from "@/lib/api/claims";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function AskClub({ club, onClose }: { club: { id: string; name: string } | null; onClose: () => void }) {
  const c = useColors(), toast = useToast();
  const [role, setRole] = useState(""), [shot, setShot] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const send = async () => {
    if (!club || !shot) return;
    setBusy(true);
    try { await clubAsk({ id: club.id }, { role, proof: "", photo: await uploadImage("verify", shot, "clubs") }); setRole(""); setShot(null); onClose(); toast("sent · we'll check it and let you know"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!club} onClose={onClose} title="verify you run it" sub={club?.name}>
      <Field value={role} onChangeText={setRole} placeholder="what you do in it, like president" accessibilityLabel="What you do in it" maxLength={60} autoCapitalize="none" />
      <T size={13.5} color={c.muted2}>a screenshot of an officer list or the club's instagram login works. only rally's team sees it.</T>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a screenshot" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setShot(r.assets[0].uri); }} style={{ height: shot ? 220 : 64, borderRadius: rad.md, borderWidth: 1, borderStyle: shot ? "solid" : "dashed", borderColor: c.line, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {shot ? <Image source={{ uri: shot }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <Row gap={8}><Icon name="upload" size={17} color={c.muted2} /><T size={14.5} weight="bold" color={c.muted2}>add a screenshot</T></Row>}
      </Pressable>
      <Button label="send for review" loading={busy} disabled={!shot || role.trim().length < 2} onPress={send} />
    </Sheet>
  );
}
