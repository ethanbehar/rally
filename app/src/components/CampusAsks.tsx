// Places and deals other students have asked for, shown where you'd suggest one: no names, just how many want it, and
// "me too" instead of sending a duplicate. When rally's team adds one, everyone who asked gets a notification.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Row, T } from "./ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

export function CampusAsks({ kind }: { kind: "place" | "deal" }) {
  const c = useColors();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["campusAsks", kind], queryFn: () => api.campusAsks(kind) });
  const list = (q.data ?? []).slice(0, 5);
  if (!list.length) return null;
  const flip = async (a: api.CampusAsk) => {
    qc.setQueryData<api.CampusAsk[]>(["campusAsks", kind], (old) => (old ?? []).map((x) => (x.id === a.id ? { ...x, mine: !a.mine, n: x.n + (a.mine ? -1 : 1) } : x)));
    try { await api.campusAskPlus(a.id, !a.mine); } catch { qc.invalidateQueries({ queryKey: ["campusAsks", kind] }); }
  };
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="black" color={c.muted2}>{kind === "place" ? "places people have asked for" : "deals people have asked for"} · tap if you want it too</T>
      <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((a, i) => (
          <Row key={a.id} gap={10} style={{ paddingHorizontal: 12, minHeight: 48, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <View style={{ flex: 1 }}>
              <T size={14} weight="bold" asis lines={1}>{a.title}</T>
              <T size={12} color={c.muted2}>{a.n} {a.n === 1 ? "person wants" : "people want"} this</T>
            </View>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: a.mine }} onPress={() => flip(a)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 11, borderRadius: rad.sm, borderWidth: 1, borderColor: a.mine ? c.pink : c.line, backgroundColor: a.mine ? c.pink : pressed ? c.press : "transparent" })}>
              {a.mine ? <Icon name="check" size={12} color={c.pinkInk} stroke={2.6} /> : null}
              <T size={12.5} weight="black" color={a.mine ? c.pinkInk : c.ink}>{a.mine ? "asked" : "me too"}</T>
            </Pressable>
          </Row>
        ))}
      </View>
    </View>
  );
}
