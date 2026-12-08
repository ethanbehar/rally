// "suggest something for campus": a place that's missing, a deal that ended, an idea. It goes to a list the admins
// and moderators work through.
import { useEffect, useState } from "react";
import { View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Button, Chip, Field, Sheet, T, useToast } from "./ui";

type Kind = "place" | "deal" | "idea" | "app" | "bug";
// what's missing on campus, what rally itself should do, and what's broken: one box for all of it
const KINDS: [Kind, string, string][] = [["place", "a place", "which place is missing, and where is it?"], ["deal", "a deal", "which place gives students a discount, and what is it?"], ["idea", "for campus", "what should rally have at your school?"], ["app", "a feature", "what should rally do that it doesn't?"], ["bug", "something broke", "what happened, and what were you doing when it did?"]];

export function SuggestSheet({ open, onClose, start = "place", prefill }: { open: boolean; onClose: () => void; start?: Kind; prefill?: string }) {
  const c = useColors();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>(start);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setKind(start); setBody(prefill ?? ""); } }, [open, start, prefill]);
  const send = async () => {
    setBusy(true);
    try { await api.suggestCampus(kind, body); toast("thanks · we'll take a look"); onClose(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="suggest something" sub="tell us what's missing at your school">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{KINDS.map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}</View>
        <Field value={body} onChangeText={setBody} multiline maxLength={300} placeholder={KINDS.find((k) => k[0] === kind)![2]} />
        <Button label="send it in" loading={busy} disabled={body.trim().length < 4} onPress={send} />
        <T size={12.5} color={c.muted2} center>the people who run rally at your school read every one</T>
      </View>
    </Sheet>
  );
}

/** The quiet row that opens it. */
export function SuggestRow({ label = "something missing? suggest it", start, prefill, quiet }: { label?: string; start?: Kind; prefill?: string; /** a footer line: small, plain, no underline */ quiet?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <T size={quiet ? 12.5 : 13} weight={quiet ? "body" : "bold"} color={c.muted2} center onPress={() => setOpen(true)} style={{ paddingVertical: quiet ? 12 : 8, textDecorationLine: quiet ? "none" : "underline" }}>{label}</T>
      <SuggestSheet open={open} onClose={() => setOpen(false)} start={start} prefill={prefill} />
    </>
  );
}
