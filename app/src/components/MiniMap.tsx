import { Image } from "expo-image";
import { View } from "react-native";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { T } from "./ui";

const MAP = require("../../assets/campusmap.jpg");
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h; };

/** The campus map behind a task card, as in the prototype: a window onto the campus map picture, a rose pin
 *  with the kind of task beside it, and a "map" chip. Which part of campus shows comes from the place name,
 *  so the same place always shows the same view. */
export function MapWindow({ place, kind }: { place: string; kind?: "pickup" | "service" | string }) {
  const c = useColors();
  const h = hash(place || "campus");
  const x = 60 + ((h * 37) % 360), y = 700 + ((h * 53) % 500);
  const pin = 30 + (h % 40);   // percent from the left
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#3f4a5c", overflow: "hidden" }}>
      <Image source={MAP} style={{ position: "absolute", width: 820, height: 1783, left: -x, top: -y }} contentFit="cover" />
      <View style={{ position: "absolute", right: 10, top: 10, flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.9)", shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
        <Icon name="map" size={12} color="#4E4440" stroke={2.4} /><T size={12} weight="bold" color="#4E4440">map</T>
      </View>
      <View style={{ position: "absolute", left: `${pin}%`, top: 22, marginLeft: -62, width: 46, height: 46, borderRadius: 23, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center", transform: [{ rotate: "-10deg" }], shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
        <Icon name={kind === "pickup" ? "box" : "tool"} size={22} color="#4E4440" />
      </View>
      <View style={{ position: "absolute", left: `${pin}%`, top: 30, marginLeft: -15, width: 30, height: 30, borderTopLeftRadius: 15, borderTopRightRadius: 15, borderBottomRightRadius: 15, borderBottomLeftRadius: 0, backgroundColor: c.rose ?? "#c8878b", transform: [{ rotate: "-45deg" }], shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }} />
    </View>
  );
}
