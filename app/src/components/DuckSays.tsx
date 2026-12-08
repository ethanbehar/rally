// The duck, talking straight to you: its picture and a rounded speech bubble beside it, with a small tail pointing at
// the duck. The bubble is the card colour with a 1.5pt ink border, the words in ink, bold and lowercase.
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { POSES, lineFor, type Pose, type Spot } from "@/lib/duck";
import { useColors } from "@/lib/theme";
import { T } from "./ui";

const SIZES = { sm: { duck: 40, text: 13, pad: 9 }, md: { duck: 64, text: 15, pad: 11 }, lg: { duck: 96, text: 17, pad: 13 } } as const;

export function DuckSays({ pose = "plain", line, spot, size = "md", center = true }: {
  pose?: Pose; /** the words, or a few to pick one from for the day */ line?: string | readonly string[]; /** or a named spot from LINES */ spot?: Spot;
  size?: keyof typeof SIZES; center?: boolean }) {
  const c = useColors();
  const z = SIZES[size];
  const words = line == null ? lineFor(spot ?? "emptyFeed") : typeof line === "string" ? line : lineFor(line, line.join("|"));
  // loading is a slow two-step waddle
  const [step, setStep] = useState(0);
  useEffect(() => { if (pose !== "waddle1") return; const t = setInterval(() => setStep((s) => 1 - s), 450); return () => clearInterval(t); }, [pose]);
  const src = pose === "waddle1" ? (step ? POSES.waddle2 : POSES.waddle1) : POSES[pose];
  return (
    <View accessible accessibilityLabel={words} style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, alignSelf: center ? "center" : "flex-start", maxWidth: "100%" }}>
      <Image source={src} style={{ width: z.duck, height: z.duck }} contentFit="contain" />
      <View style={{ flexShrink: 1, marginBottom: z.duck * 0.42 }}>
        {/* the tail: a small square turned on its corner, tucked under the bubble's left edge */}
        <View style={{ position: "absolute", left: -5, bottom: 9, width: 11, height: 11, backgroundColor: c.card, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: c.ink, transform: [{ rotate: "45deg" }] }} />
        <View style={{ paddingHorizontal: z.pad + 2, paddingVertical: z.pad - 2, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.ink }}>
          <T size={z.text} weight="black" color={c.ink}>{words}</T>
        </View>
        {/* the tail's inside, over the bubble's border so they read as one shape */}
        <View style={{ position: "absolute", left: 0.5, bottom: 9.5, width: 4, height: 10, backgroundColor: c.card }} />
      </View>
    </View>
  );
}
