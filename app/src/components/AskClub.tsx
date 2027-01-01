// "i run this club", in the app: asks the rally team for the club's private link. It never hands the page over by itself.
// They're signed in, so the name and school email come from their account.
import { useState } from "react";
import { View } from "react-native";
import { Button, Field, Sheet, T, useToast } from "@/components/ui";
import { clubAsk } from "@/lib/api/claims";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export function AskClub({ club, onClose }: { club: { id: string; name: string } | null; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [role, setRole] = useState("");
  const [proof, setProof] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!club) return;
    setBusy(true);
    try { await clubAsk({ id: club.id }, { role, proof }); setRole(""); setProof(""); onClose(); toast("sent · we'll email your school address"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!club} onClose={onClose} title={`you run ${club?.name ?? "this club"}?`} footer={<Button label="ask for the page" loading={busy} disabled={role.trim().length < 2 || proof.trim().length < 4} onPress={send} />}>
      <View style={{ gap: 10 }}>
        <Field label="what you do in it" value={role} onChangeText={setRole} placeholder="president" maxLength={60} autoCapitalize="none" />
        <Field label="something that shows it" value={proof} onChangeText={setProof} placeholder="the club's instagram, an officer list, a link" maxLength={500} multiline />
        <T size={13} color={c.muted2}>we check it's you, then email a link to your school address.</T>
      </View>
    </Sheet>
  );
}
