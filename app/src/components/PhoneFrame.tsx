// A phone drawn round a page on a computer: the metal edge, the black one inside it, and the row along the top with the time.
// `on` false draws nothing at all but keeps the same boxes, so going from a phone to a computer never starts the page over.
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { T } from "@/components/ui";
import { isDark } from "@/lib/isDark";

export const PHONE_W = 390;
export function PhoneFrame({ on, paper, height, children }: { on: boolean; /** what the page is on: the top row takes its color */ paper: string; height?: number; children: ReactNode }) {
  const ink = isDark(paper) ? "#FFFFFF" : "#14110F", grow = { flex: 1, minHeight: 0, minWidth: 0 } as const;
  return (
    <View style={on ? { width: PHONE_W + 26, height, flexShrink: 1, minHeight: 0, alignSelf: "center", marginVertical: 20, padding: 3, borderRadius: 59, backgroundColor: "#BDB5AE", backgroundImage: "linear-gradient(135deg,#D9D3CD,#A79E97 35%,#CFC8C2 60%,#968D86)", boxShadow: "0 24px 60px rgba(20,12,8,0.24), 0 4px 14px rgba(20,12,8,0.12)" } as object : grow}>
      {on ? [[108, 28], [162, 50], [224, 50]].map(([top, h]) => <View key={top} style={{ position: "absolute", left: -3, top, width: 3, height: h, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, backgroundColor: "#A79E97" }} />) : null}
      {on ? <View style={{ position: "absolute", right: -3, top: 184, width: 3, height: 76, borderTopRightRadius: 2, borderBottomRightRadius: 2, backgroundColor: "#A79E97" }} /> : null}
      <View style={on ? { ...grow, padding: 10, borderRadius: 56, overflow: "hidden", backgroundColor: "#0B0A0A" } : grow}>
        <View style={on ? { ...grow, borderRadius: 46, overflow: "hidden", isolation: "isolate", willChange: "transform", backgroundColor: paper } as object : grow}>
          {on ? <View pointerEvents="none" style={{ height: 50, flexDirection: "row", alignItems: "center", paddingHorizontal: 30, backgroundColor: paper }}>
            <T size={14.5} weight="bold" color={ink} style={{ flex: 1 }}>{new Date().toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).replace(/ [AP]M/, "")}</T>
            <View style={{ width: 92, height: 27, borderRadius: 14, backgroundColor: "#000000" }} />
            <View style={{ flex: 1, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 5 }}>
              <Svg width={17} height={11} viewBox="0 0 17 11">{[4, 6, 8.5, 11].map((h, i) => <Rect key={h} x={i * 4.6} y={11 - h} width={3} height={h} rx={0.9} fill={ink} />)}</Svg>
              <Svg width={15} height={11} viewBox="0 0 15 11"><Path d="M7.500 2.300c2.100 0 4 .8 5.400 2.100l1-1.100A9.300 9.300 0 0 0 7.500.800 9.300 9.300 0 0 0 1.100 3.300l1 1.100a7.800 7.800 0 0 1 5.400-2.100zm0 3.400c1.200 0 2.300.5 3.100 1.200l1-1.100a6 6 0 0 0-8.200 0l1 1.100c.8-.7 1.900-1.200 3.100-1.200zm1.800 2.600a2.700 2.700 0 0 0-3.600 0L7.500 10.300z" fill={ink} /></Svg>
              <Svg width={25} height={12} viewBox="0 0 25 12"><Rect x={0.5} y={0.5} width={21} height={11} rx={3.3} stroke={ink} strokeOpacity={0.4} fill="none" /><Rect x={2} y={2} width={18} height={8} rx={2} fill={ink} /><Path d="M23 4v4c.8-.3 1.400-1.100 1.400-2s-.6-1.700-1.400-2z" fill={ink} fillOpacity={0.45} /></Svg>
            </View>
          </View> : null}
          {children}
        </View>
        {/* the corners, painted over the top: a browser leaves white ones where a photo effect meets a rounded edge */}
        {on ? <View pointerEvents="none" style={{ position: "absolute", top: 10, left: 10, right: 10, bottom: 10, borderRadius: 46, boxShadow: "0 0 0 40px #0B0A0A" } as object} /> : null}
      </View>
    </View>);
}
