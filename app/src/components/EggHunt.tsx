// The golden goose egg hunt: QR stickers of golden eggs hidden around campus. Each one found fills in a piece of the
// big egg; the first person to find them all wins something real. These are the pieces the pages share.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";
import { TodayCard } from "@/components/TodayStrip";
import { T } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

// gold is artwork, so it stays gold in dark mode too
export const GOLD = "#E8B84A", GOLD_DEEP = "#C08A22", GOLD_LIGHT = "#F7DC8C";
const EGG = "M50 4 C 79 4 96 52 96 82 C 96 110 75 126 50 126 C 25 126 4 110 4 82 C 4 52 21 4 50 4 Z";

/** One golden egg, as on the stickers. */
export function GoldenEgg({ size = 60 }: { size?: number }) {
  return (
    <Svg width={size * 0.77} height={size} viewBox="0 0 100 130">
      <Path d={EGG} fill={GOLD} stroke={GOLD_DEEP} strokeWidth={4} />
      <Path d="M30 40 C 34 26 42 18 50 16" stroke={GOLD_LIGHT} strokeWidth={7} strokeLinecap="round" fill="none" />
      <Ellipse cx={34} cy={56} rx={5} ry={8} fill={GOLD_LIGHT} opacity={0.8} />
    </Svg>
  );
}

/** The big egg in pieces: a band for each egg hidden on campus, gold once found, an outline until then. */
export function EggPieces({ total, found, size = 220, fresh }: { total: number; found: number[]; size?: number; /** the piece just found, drawn a touch brighter */ fresh?: number | null }) {
  const c = useColors();
  const n = Math.max(1, total), h = 122 / n, have = new Set(found);
  return (
    <Svg width={size * 0.77} height={size} viewBox="0 0 100 130" accessibilityLabel={`${found.length} of ${total} pieces found`}>
      <Defs><ClipPath id="egg"><Path d={EGG} /></ClipPath></Defs>
      <Path d={EGG} fill={c.soft} />
      <G clipPath="url(#egg)">
        {Array.from({ length: n }, (_, i) => have.has(i + 1) ? <Rect key={i} x={0} y={4 + i * h} width={100} height={h + 0.6} fill={fresh === i + 1 ? GOLD_LIGHT : i % 2 ? GOLD : "#EDC25A"} /> : null)}
        {Array.from({ length: n - 1 }, (_, i) => <Rect key={"l" + i} x={0} y={4 + (i + 1) * h - 0.6} width={100} height={1.2} fill={c.bg} opacity={0.55} />)}
      </G>
      <Path d={EGG} fill="none" stroke={found.length ? GOLD_DEEP : c.line} strokeWidth={3} strokeDasharray={found.length === total ? undefined : "6 5"} />
    </Svg>
  );
}

export const useHunt = () => useQuery({ queryKey: ["hunt"], queryFn: api.huntNow, staleTime: 60_000 });

/** For home's today strip: only while a hunt is on at your school. */
export function EggHuntCard({ style }: { style?: any }) {
  const c = useColors();
  const h = useHunt().data;
  if (!h) return null;
  return (
    <TodayCard style={style} label={h.title} onPress={() => router.push("/hunt" as never)} tint={c.butter} thumb={<GoldenEgg size={42} />}
      kicker="golden egg hunt" title={h.title}
      sub={h.done ? (h.i_won ? "you found them all first" : `you found them all · ${h.place ? ordinal(h.place) : "done"}`) : `${h.found.length} of ${h.total} found · ${h.hunters} hunting`} />
  );
}

export const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");

/** What a scan did: the piece it unlocked, how many you have, and the finish. */
export function ScanResult({ r }: { r: api.HuntScan }) {
  const c = useColors();
  if (!r.ok) return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 20 }}>
      <GoldenEgg size={70} />
      <T size={18} weight="display" center>{r.why === "slow" ? "that's a lot of tries" : r.why === "over" ? "this hunt is over" : "this egg isn't part of a hunt right now"}</T>
      <T size={13.5} color={c.muted2} center>{r.why === "slow" ? "give it an hour and scan again" : "keep an eye on home for the next one"}</T>
    </View>
  );
  const total = r.total ?? 0, mine = r.mine ?? 0;
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}>
      <EggPieces total={total} found={r.found ?? []} fresh={r.first ? r.piece : null} size={200} />
      <T size={13} weight="black" color={c.muted2}>{r.first ? `piece ${r.piece} unlocked` : `you already found piece ${r.piece}`}</T>
      <T size={26} weight="display" center>{mine} of {total} found</T>
      {r.team ? <T size={12.5} color={c.muted2} center>you're on the rally team, so your scans are only a test and never count</T> : null}
      {r.done ? (
        r.i_won ? <T size={15} weight="bold" center asis>you found them all, first. the rally team will be in touch about {r.prize}.</T>
          : <T size={15} weight="bold" center asis>you found them all{r.place ? `, ${ordinal(r.place)}` : ""}.{r.winner_name ? ` ${r.winner_name} got there first.` : ""}</T>
      ) : <T size={14} color={c.muted2} center>{total - mine} more hidden around campus. keep looking</T>}
    </View>
  );
}
