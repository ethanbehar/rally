// Picking your ride, in the profile editor: one of the banner goose's six, with your own picture in it. One plain
// choice, changed any time. Nothing to earn or collect.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { PersonRide, RIDES, RIDE_LABEL, type Ride } from "@/components/GooseRide";
import { Icon } from "@/components/Icon";
import { T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export function RidePicker() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const p = me.data as (api.Profile & { ride?: string | null }) | undefined;
  const [busy, setBusy] = useState(false);
  if (!p) return null;
  const pick = async (r: Ride | null) => {
    if (busy) return; setBusy(true);
    try { await api.updateMe({ ride: r } as any); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["profile", p.id] }); toast(r ? `you're on the ${RIDE_LABEL[r]}` : "no ride · just your picture"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const tile = (on: boolean) => ({ width: "31.5%" as const, height: 92, borderRadius: rad.md, borderWidth: on ? 2 : 1, borderColor: on ? c.ink : c.div, backgroundColor: c.card, alignItems: "center" as const, justifyContent: "center" as const, gap: 4 });
  return (
    <View style={{ gap: 8 }}>
      <T size={13} weight="bold" color={c.muted2}>your ride</T>
      <T size={12.5} color={c.muted2}>your picture rides in it on your profile and on leaderboards</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {RIDES.map((r) => { const on = p.ride === r; return (
          <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={RIDE_LABEL[r]} onPress={() => pick(on ? null : r)} style={({ pressed }) => [tile(on), { opacity: pressed ? 0.7 : 1 }]}>
            <PersonRide name={p.full_name} path={p.avatar_path} id={p.id} ride={r} size={40} />
            <T size={12} weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2}>{RIDE_LABEL[r]}</T>
          </Pressable>
        ); })}
      </View>
      {p.ride ? <Pressable onPress={() => pick(null)} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}><Icon name="close" size={11} color={c.muted2} /><T size={12.5} weight="bold" color={c.muted2}>no ride, just my picture</T></Pressable> : null}
    </View>
  );
}
