import { fx } from "@/lib/theme";
// Everyone's drawings set out in a scene: a pumpkin field, a snowy hill, a meadow. The most-voted stand at the front
// and biggest; the rest fill the rows behind. It's the home banner for the week, and the top of the drawing page.
import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";
import { DrawView } from "@/components/Draw";
import type { Mark } from "@/lib/api";

export const SCENES: Record<string, { label: string; sky: string; far: string; ground: string; line: string }> = {
  pumpkins: { label: "pumpkin field", sky: fx.butter, far: "#F3B9A6", ground: "#EBD7C3", line: "#6B5048" },
  snow: { label: "snowy hill", sky: fx.denimSoft, far: "#EEF4F5", ground: fx.cream, line: "#6B5048" },
  hearts: { label: "hearts", sky: "#ffd5d8", far: "#F3B9A6", ground: fx.pink, line: "#6B5048" },
  flowers: { label: "flower garden", sky: fx.denimSoft, far: "#B9CDAE", ground: "#DCE5D2", line: "#6B5048" },
  meadow: { label: "meadow", sky: "#EBF3F5", far: "#DCE5D2", ground: "#B9CDAE", line: "#6B5048" },
  night: { label: "night sky", sky: "#3f4a5c", far: "#2c3443", ground: "#2c3443", line: fx.cream },
};

/** Where each drawing stands: rows from the front (big) to the back (small), nudged so they don't line up like a grid. */
export function placeMarks(n: number, w: number, h: number, floor: number, ceil = 0) {
  const out: { x: number; y: number; s: number }[] = [];
  let size = Math.min(h * 0.3, w / 4.2), y = h - floor - size, row = 0;
  while (out.length < n && row < 5 && size > 18 && y >= ceil) {
    const per = Math.max(1, Math.floor((w - 16) / (size * 1.02)));
    const take = Math.min(per, n - out.length);
    const gap = (w - take * size) / (take + 1);
    for (let i = 0; i < take; i++) out.push({ x: gap + i * (size + gap) + (row % 2 ? size * 0.12 : -size * 0.08), y: y + ((i * 7 + row * 3) % 5) * 1.6, s: size });
    row++; size *= 0.74; y -= size * 0.82;
  }
  return out;
}

export function DrawField({ marks, scene, width, height, floor = 14, ceil = 0, onPick, goose = true, friends }: { /** nothing is placed above this (the logo sits at the top of the home banner) */ ceil?: number; marks: Mark[]; scene: string; width: number; height: number; /** kept clear at the bottom (the page card overlaps the banner there) */ floor?: number; onPick?: (m: Mark) => void; goose?: boolean; /** ring the drawings by your friends */ friends?: boolean }) {
  const sc = SCENES[scene] ?? SCENES.meadow;
  const horizon = height * 0.46;
  marks = marks.filter((m) => m.kind !== "sticker");   // the wall is drawings only now: older picked stickers don't show
  const spots = placeMarks(marks.length, width, height, floor, ceil);
  return (
    <View {...({ dataSet: { strip: sc.sky } } as object)} style={{ width, height, overflow: "hidden", backgroundColor: sc.sky }}>
      <Svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
        {scene === "night" ? [0.1, 0.24, 0.4, 0.55, 0.7, 0.86, 0.33, 0.62, 0.92].map((f, i) => <Circle key={i} cx={width * f} cy={12 + ((i * 37) % (horizon - 10))} r={1.6 + (i % 3) * 0.6} fill="#fffdf6" opacity={0.8} />) : (
          <>
            <Circle cx={width * 0.82} cy={horizon * 0.42} r={22} fill={scene === "snow" ? "#fffdf6" : fx.butter} stroke={sc.line} strokeWidth={2.5} />
            <Ellipse cx={width * 0.2} cy={horizon * 0.5} rx={30} ry={11} fill="#fffdf6" stroke={sc.line} strokeWidth={2.5} />
          </>
        )}
        <Path d={`M-10 ${horizon} Q${width * 0.25} ${horizon - 26} ${width * 0.5} ${horizon - 6} T${width + 10} ${horizon - 14} V${height + 10} H-10 Z`} fill={sc.far} stroke={sc.line} strokeWidth={2.5} />
        <Path d={`M-10 ${horizon + 34} Q${width * 0.3} ${horizon + 10} ${width * 0.6} ${horizon + 30} T${width + 10} ${horizon + 22} V${height + 10} H-10 Z`} fill={sc.ground} stroke={sc.line} strokeWidth={2.5} />
        {scene === "pumpkins" ? [0.12, 0.38, 0.66, 0.9].map((f, i) => <Path key={i} d={`M${width * f} ${horizon + 40 + i * 4} q10 -8 20 0`} stroke="#7FA06C" strokeWidth={3} fill="none" strokeLinecap="round" />) : null}
        {scene === "flowers" || scene === "meadow" ? [0.08, 0.3, 0.52, 0.74, 0.94].map((f, i) => <Path key={i} d={`M${width * f} ${horizon + 46 + (i % 2) * 8} l-4 -10 m4 10 l0 -13 m0 13 l4 -10`} stroke="#7FA06C" strokeWidth={2.5} fill="none" strokeLinecap="round" />) : null}
        {scene === "snow" ? [0.07, 0.19, 0.33, 0.48, 0.61, 0.77, 0.9].map((f, i) => <Circle key={i} cx={width * f} cy={10 + ((i * 53) % (height * 0.5))} r={2.6} fill="#fffdf6" stroke={sc.line} strokeWidth={1} />) : null}
        <Rect x={0} y={0} width={0} height={0} />
      </Svg>
      {goose ? <Image source={require("../../assets/goose.png")} style={{ position: "absolute", right: width * 0.05, top: horizon - 44, width: 46 * (400 / 388), height: 46 }} contentFit="contain" /> : null}
      {/* back rows first, so the front row overlaps them */}
      {marks.slice(0, spots.length).map((m, i) => ({ m, p: spots[i] })).reverse().map(({ m, p }) => (
        <Pressable key={m.id} accessibilityLabel={`Drawing by ${m.name}`} disabled={!onPick} onPress={() => onPick?.(m)} style={{ position: "absolute", left: p.x, top: p.y, width: p.s, height: p.s, opacity: m.status === "pending" ? 0.55 : 1 }}>
          {friends && m.friend ? <View style={{ position: "absolute", left: -3, top: -3, right: -3, bottom: -3, borderRadius: p.s * 0.32, borderWidth: 2, borderColor: fx.denim, borderStyle: "dashed" }} /> : null}
          <DrawView strokes={m.strokes} sticker={m.sticker} color={m.color} who={{ name: m.name, path: m.avatar_path, id: m.user_id }} size={m.kind === "sticker" ? p.s * 0.78 : p.s} />
        </Pressable>
      ))}
    </View>
  );
}
