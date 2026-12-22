import { matte } from "@/lib/frost";
// "This or that" days of the daily drop, as a real tally: two sides, tap one. Once you've picked, each side shows the
// whole campus's picks as tally marks (bundles of five) with the count, and your friends' faces on the side they
// picked. Everyone else stays anonymous.
import { Pressable, View } from "react-native";
import { Avatar, T } from "./ui";
import { useColors, rad } from "@/lib/theme";
import { BOARD_INK, MARKER, Whiteboard } from "./DropNotes";

const Column = ({ children }: { children: React.ReactNode }) => <View style={{ gap: 8 }}>{children}</View>;

type Friend = { user_id: string; body: string; user: { id: string; full_name: string; avatar_path: string | null } };
const MAX_MARKS = 40;   // past this the bundles stop growing and the count carries it

function Marks({ n, color }: { n: number; color: string }) {
  const shown = Math.min(n, MAX_MARKS);
  const bundles = Math.floor(shown / 5), rest = shown % 5;
  const bar = { width: 2.5, height: 20, borderRadius: 1.5, backgroundColor: color } as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9, rowGap: 8, minHeight: 20 }}>
      {Array.from({ length: bundles }, (_, b) => (
        <View key={b} style={{ flexDirection: "row", gap: 3.5 }}>
          {[0, 1, 2, 3].map((i) => <View key={i} style={bar} />)}
          {/* the fifth mark crosses the four */}
          <View style={{ position: "absolute", left: -3, top: 9, width: 22, height: 2.5, borderRadius: 1.5, backgroundColor: color, transform: [{ rotate: "-28deg" }] }} />
        </View>
      ))}
      {rest ? <View style={{ flexDirection: "row", gap: 3.5 }}>{Array.from({ length: rest }, (_, i) => <View key={i} style={bar} />)}</View> : null}
    </View>
  );
}

/** Each side of a "this or that" has its own colour everywhere it shows: the first pink, the second blue. */
export const sideColors = (c: ReturnType<typeof useColors>, i: number) => (i === 1 ? { bg: c.blue, ink: c.blueInk } : { bg: c.pink, ink: c.pinkInk });

export function PickTally({ options, tally, mine, friends, onPick, onOpen, compact }: { options: string[]; tally: Record<string, number> | null; mine: string | null; friends: Friend[]; onPick: (o: string) => void;
  /** once you've picked, tapping a side opens the drop page (like the rest of the card) */ onOpen?: () => void; compact?: boolean }) {
  const c = useColors();
  const picked = !!mine;
  // tally marks stay readable at any size: past 40 picks on the bigger side, each mark stands for a share, and the
  // number and percentage carry the exact count ("62% · 1,240")
  const two = options.slice(0, 2).map((o) => tally?.[o] ?? 0);
  const top = Math.max(0, ...two), total = two.reduce((a, b) => a + b, 0);
  const scale = top > MAX_MARKS ? MAX_MARKS / top : 1;
  const Wrap = picked ? Whiteboard : Column;
  return (
    // before you pick: two big white pills, one under the other, nothing else to look at, so the only thing to do is
    // tap one (Dec 20). after: the two sides side by side with the tally
    <Wrap>
      {options.slice(0, 2).map((o, i) => {
        const n = tally?.[o] ?? 0, me = mine === o, side = sideColors(c, i);
        const who = picked ? friends.filter((f) => f.body === o && f.user) : [];
        return (
          <Pressable key={o} disabled={picked && !onOpen} accessibilityRole="button" accessibilityLabel={picked ? `${o}, ${n.toLocaleString()} picks${me ? ", yours" : ""}` : `Pick ${o}`} onPress={() => (picked ? onOpen?.() : onPick(o))}
            style={({ pressed }) => (picked
              ? { flex: 1, minHeight: compact ? 96 : 120, padding: 12, gap: 9, justifyContent: "flex-start" as const }
              : { minHeight: 50, paddingHorizontal: 18, paddingVertical: 10, borderRadius: rad.md, backgroundColor: pressed ? c.ink : c.card, borderWidth: 1.5, borderColor: c.grey1, alignItems: "center" as const, justifyContent: "center" as const, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            {({ pressed }) => (<>
            <T size={picked ? 16 : 16} weight={picked ? "display" : "bold"} color={picked ? BOARD_INK : pressed ? c.bg : c.ink} asis center={!picked} lines={2}>{o}</T>
            {picked ? <View style={{ height: 3, width: "70%", marginTop: -6, borderRadius: 2, backgroundColor: MARKER[i], transform: [{ rotate: i ? "0.8deg" : "-0.8deg" }] }} /> : null}
            {picked ? (
              <>
                <Marks n={Math.max(n ? 1 : 0, Math.round(n * scale))} color={MARKER[i]} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: "auto" }}>
                  <T size={13} weight="black" color={BOARD_INK} style={{ flex: 1 }} lines={1}>{total > 0 ? `${Math.round((n / total) * 100)}%` : "0%"}<T size={12} weight="bold" color="rgba(59,47,42,0.6)"> · {n.toLocaleString()}{me ? " · you" : ""}</T></T>
                  <View style={{ flexDirection: "row" }}>
                    {who.slice(0, 4).map((f, i) => <View key={f.user_id} style={{ marginLeft: i ? -7 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: "#FEFEFC" }}><Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={20} /></View>)}
                    {who.length > 4 ? <T size={11} weight="bold" color={c.muted2} style={{ marginLeft: 3, alignSelf: "center" }}>+{who.length - 4}</T> : null}
                  </View>
                </View>
              </>
            ) : null}
            </>)}
          </Pressable>
        );
      })}
    </Wrap>
  );
}
