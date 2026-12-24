// The egg hunt's own page: the big egg with the pieces you've found, the prize, and a scanner for the next sticker.
import { Locked } from "@/components/Unlocks";
import { useUnlocks } from "@/hooks/unlocks";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { EggPieces, GoldenEgg, ScanResult, ordinal, useHunt } from "@/components/EggHunt";
import { Scanner } from "@/components/Scanner";
import { Button, Loading, Screen, Sheet, T } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

function HuntPageInner() {
  const c = useColors();
  const qc = useQueryClient();
  const q = useHunt();
  const [scan, setScan] = useState(false);
  const [r, setR] = useState<api.HuntScan | null>(null);
  const h = q.data;
  const read = async (path: string) => {
    const m = /\/egg\/([A-Za-z0-9]{6,20})/.exec(path);
    if (!m) { setR({ ok: false, why: "none" }); return; }
    try { setR(await api.huntScan(m[1])); qc.invalidateQueries({ queryKey: ["hunt"] }); } catch { setR({ ok: false, why: "none" }); }
  };
  if (q.isLoading) return <Screen title="golden egg hunt"><Loading /></Screen>;
  if (!h) return (
    <Screen title="golden egg hunt">
      <View style={{ alignItems: "center", gap: 10, paddingTop: 30 }}>
        <GoldenEgg size={90} />
        <T size={20} weight="display" center>no hunt on right now</T>
        <T size={14} color={c.muted2} center>when there is, it shows up on home</T>
      </View>
    </Screen>
  );
  return (
    <Screen title="golden egg hunt">
      <View style={{ alignItems: "center", gap: 6 }}>
        <T size={22} weight="display" asis center>{h.title}</T>
        {h.blurb ? <T size={14} color={c.muted2} asis center>{h.blurb}</T> : null}
      </View>
      <View style={{ alignItems: "center", paddingVertical: 6 }}><EggPieces total={h.total} found={h.found} size={230} /></View>
      <T size={26} weight="display" center>{h.found.length} of {h.total} found</T>
      <T size={13.5} color={c.muted2} center>{h.done ? (h.i_won ? "you found them all first" : `you found them all${h.place ? `, ${ordinal(h.place)}` : ""}`) : "find the stickers. scan them."}</T>
      <View style={{ padding: 12, gap: 3, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <T size={12.5} weight="bold" color={c.muted2}>the prize, for whoever finds them all first</T>
        <T size={16} weight="black" asis>{h.prize}</T>
        <T size={12.5} color={c.muted2} asis>{h.won ? (h.i_won ? "that's you. the rally team will be in touch" : `${h.winner_name ?? "someone"} won it · you can still finish the set`) : `${h.hunters} ${h.hunters === 1 ? "person is" : "people are"} hunting · nobody has all of them yet`}</T>
      </View>
      {h.team ? <T size={12.5} color={c.muted2} center>you're on the rally team: your scans test the stickers and never count</T> : null}
      <Button icon="camera" label="scan an egg" onPress={() => { setR(null); setScan(true); }} />
      <Sheet open={scan} onClose={() => setScan(false)} title={r ? undefined : "point at a golden egg"}>
        {r ? <><ScanResult r={r} /><Button kind="soft" label="scan another" onPress={() => setR(null)} /></> : <Scanner on={scan && !r} onLink={read} />}
      </Sheet>
    </Screen>
  );
}

/** Not on at this school yet? Say so, instead of the page. */
export default function HuntPage() {
  const u = useUnlocks();
  if (true && u.ready && !u.on("campus")) return <Locked k="campus" />;
  return <HuntPageInner />;
}
