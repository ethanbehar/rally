// Making your mark: a small drawing. Used for the wall (at sign-up, skippable, and any time after) and for a drawing
// week. Drawings only: the ready-made stickers (your photo or the duck on a ride) looked out of place among them.
import { rulesOk } from "@/components/RulesCheck";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { DrawPad, RidePick } from "@/components/Draw";
import { seasonRide } from "@/components/GooseRide";
import { useMe } from "@/hooks/data";
import { Button, Row, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export function MarkMaker({ week, drawOnly, hint, label = "add it", onDone }: { week: string | null; drawOnly?: boolean; hint?: string; label?: string; onDone?: (status: api.Mark["status"]) => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 48, 340);
  const mode = "draw" as "sticker" | "draw";
  void drawOnly;
  const [strokes, setStrokes] = useState<api.Stroke[]>([]);
  // a ready-made mark is you (your picture) or the duck, riding something. starts on your ride, or the season's
  const me = useMe().data as any;
  const [sticker, setSticker] = useState<string | null>(null);
  const pickVal = sticker ?? `ride:${me?.ride && me.ride !== "none" ? me.ride : seasonRide()}:${me?.avatar_path ? "me" : "duck"}`;
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (mode === "draw" && !(await rulesOk())) return;   // a drawing goes to a mod: the first time, say what's not ok
    setBusy(true);
    try {
      const st = await api.drawingSubmit(week, mode === "draw" ? { kind: "draw", strokes } : { kind: "sticker", sticker: pickVal, color: null });
      qc.invalidateQueries({ queryKey: ["drawField", week] }); qc.invalidateQueries({ queryKey: ["homeLook"] });
      toast(st === "pending" ? "it's in · a campus mod takes a quick look before it shows" : "it's up");
      setStrokes([]);
      onDone?.(st);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 14, alignItems: "center" }}>
      {mode === "draw" ? <DrawPad size={size} value={strokes} onChange={setStrokes} hint={hint ?? "draw with your finger"} /> : null}
      <View style={{ alignSelf: "stretch" }}><Button label={label} loading={busy} disabled={mode === "draw" && !strokes.length} onPress={send} /></View>
      {mode === "draw" ? <T size={12} color={c.muted2} center>a campus mod looks at drawings before everyone sees them. keep it kind.</T> : null}
    </View>
  );
}
