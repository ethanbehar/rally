// The daily drop's look: friends' answers as small flat cards you slide through.
// Until you answer, the cards show who answered and keep what they said sealed (never blurred).
import { showDropCard } from "./DropCard";
import { sideColors } from "./DropTally";
import React from "react";
import { isMusicLink } from "@/lib/music";
import { router } from "expo-router";
import { useState } from "react";
import { FlagSheet, type FlagTarget } from "./FlagSheet";
import { Image } from "expo-image";
import { Pressable, ScrollView, View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { Icon } from "@/components/Icon";
import { Avatar, T } from "./ui";
import { useColors, rad } from "@/lib/theme";

export const BOARD_INK = "#3B2F2A";
/** the two markers: the first side's pink, the second's blue (the same sides as the tally colours) */
export const MARKER = ["#D9668C", "#4E86C4"];
/** A whiteboard, said simply (Dec 22: the thick grey frame and tray were bulky): a clean white board with a hairline
 *  edge, a hand-drawn marker line down the middle between its two children, and one marker resting in the corner.
 *  It stays white in the dark look, like a real one would. */
export function Whiteboard({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ borderRadius: 14, borderWidth: 1, borderColor: "rgba(59,47,42,0.14)", backgroundColor: "#FEFEFC", overflow: "hidden", shadowColor: "#3A2A1C", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
      <View style={{ flexDirection: "row", paddingBottom: 10 }}>
        {children}
        <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: 12, bottom: 18, width: 2.5, marginLeft: -1, borderRadius: 2, backgroundColor: "rgba(59,47,42,0.75)", transform: [{ rotate: "0.5deg" }] }} />
      </View>
      {/* the marker: a body and its cap, lying along the bottom edge */}
      <View pointerEvents="none" style={{ position: "absolute", right: 12, bottom: 7, flexDirection: "row", alignItems: "center", transform: [{ rotate: "-3deg" }] }}>
        <View style={{ width: 30, height: 7, borderTopLeftRadius: 3.5, borderBottomLeftRadius: 3.5, backgroundColor: "#E4DFD7" }} />
        <View style={{ width: 11, height: 7, borderTopRightRadius: 3.5, borderBottomRightRadius: 3.5, backgroundColor: MARKER[0] }} />
      </View>
    </View>
  );
}

export type DropFriend = { id?: string; user_id: string; body: string; /** when they answered */ created_at?: string; user: { id: string; full_name: string; avatar_path: string | null } };

export function DropNote({ f, i, hidden, mine, width = 148, photo, onHold, onLocked }: { /** tapping a sealed answer: open your own answer box */ onLocked?: () => void; f: DropFriend; i: number; hidden?: boolean; mine?: boolean; width?: number | "auto"; /** the body is a photo (photo of the week) */ photo?: boolean; onHold?: () => void }) {
  const c = useColors();
  // sticky notes (Dec 20): each answer is a little note in one of four soft colours, a hair crooked, like a wall of
  // them in a dorm hallway. yours is the cream one with the dark edge
  // one colour for every note (they were four different ones, which read as meaning something, Dec 20)
  const NOTE = [c.wheatSoft];
  const bg = mine ? c.card : hidden ? c.soft : NOTE[i % NOTE.length];
  const tilt = mine || hidden ? "0deg" : ["-1.6deg", "1.2deg", "-0.8deg", "1.8deg"][i % 4];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hidden ? `${f.user.full_name} answered. answer to see theirs` : undefined} disabled={mine || (hidden && !onLocked)} onPress={() => (hidden ? onLocked?.() : showDropCard({ user: f.user, body: f.body }))} delayLongPress={200} onLongPress={onHold}
      style={({ pressed }) => ({ width: width === "auto" ? undefined : width, minHeight: 88, padding: 11, gap: 7, borderRadius: 3, backgroundColor: bg,
        borderWidth: mine ? 1.5 : 0, borderColor: c.ink, transform: [{ rotate: tilt }, { scale: pressed ? 0.985 : 1 }] })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={20} />
        <T size={12.5} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{mine ? "you" : f.user.full_name.split(" ")[0]}</T>
      </View>
      {photo && hidden ? (
        // a photo you haven't earned yet is sealed like a written answer, not blurred: a blur reads as a paywall
        <View style={{ height: 96, borderRadius: rad.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Icon name="camera" size={16} color={c.muted2} />
          <T size={12.5} weight="bold" color={c.muted2}>add yours to see it</T>
        </View>
      ) : photo ? (
        <View style={{ height: 96, borderRadius: 3, overflow: "hidden", backgroundColor: c.soft }}>
          <Image source={{ uri: publicUrl("media", f.body)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        </View>
      ) : (
        // not answered yet: who answered, and their answer sealed (no blurred words to squint at); yours opens theirs
        hidden ? (
          <View style={{ flex: 1, minHeight: 36, borderRadius: rad.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
            <Icon name="lock" size={13} color={c.muted2} />
            <T size={12.5} weight="bold" color={c.muted2}>answered</T>
          </View>
        ) : isMusicLink(f.body) ? <T size={14} weight="bold" asis lines={2} style={{ lineHeight: 18 }}>a song on {/spotify/i.test(f.body) ? "spotify" : /apple/i.test(f.body) ? "apple music" : /soundcloud/i.test(f.body) ? "soundcloud" : "youtube"} · open the drop to play it</T>
        : <T size={14} asis lines={4} style={{ lineHeight: 18 }}>{f.body}</T>
      )}
    </Pressable>
  );
}

/** A row of notes you can slide through. */
export function DropNotesRow({ friends, hidden, mine, empty, photo, onLocked }: { friends: DropFriend[]; hidden?: boolean; mine?: DropFriend | null; empty?: string; photo?: boolean; /** a sealed answer was tapped */ onLocked?: () => void }) {
  const c = useColors();
  const [flag, setFlag] = useState<FlagTarget>(null);
  return (
    <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 8, gap: 10, alignItems: "flex-start" }}>
      {mine ? <DropNote f={mine} i={5} mine photo={photo} /> : null}
      {friends.map((f, i) => <DropNote key={f.user_id} f={f} i={i} hidden={hidden} photo={photo} onLocked={onLocked} onHold={!photo && f.id ? () => setFlag({ type: "drop", id: f.id!, userId: f.user_id, name: f.user.full_name }) : undefined} />)}
      {!friends.length ? (
        <View style={{ width: 148, minHeight: 88, padding: 11, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, justifyContent: "center" }}>
          <T size={13} weight="bold" color={c.muted2}>{empty ?? "no friends yet today. yours could be the first note"}</T>
        </View>
      ) : null}
    </ScrollView>
    {/* hold a friend's answer to report it or block them */}
    <FlagSheet target={flag} onClose={() => setFlag(null)} />
    </>
  );
}

/** "Maya, Jordan and 3 more answered" */
export function answeredLine(friends: DropFriend[]) {
  const names = friends.slice(0, 2).map((f) => f.user.full_name.split(" ")[0]);
  const n = friends.length;
  return !n ? "" : n === 1 ? `${names[0]} answered` : n === 2 ? `${names[0]} and ${names[1]} answered` : `${names[0]}, ${names[1]} and ${n - 2} more answered`;
}

/** Friends' answers as a wall of sticky notes, two across (the drop page). Tap one for the person, hold to report. */
export function NoteWall({ friends, format, onHold }: { friends: DropFriend[]; /** how to show the answer (a pick's side, "7 / 10") */ format?: (body: string) => string; onHold?: (f: DropFriend) => void }) {
  // a board, like the campus wall: a dozen notes pinned at slightly different heights on a soft panel, not a list.
  // past twelve it says how many more there are instead of growing forever (Dec 20)
  const shown = friends.slice(0, 12), more = friends.length - shown.length;
  return (
    <View style={{ borderRadius: 18, backgroundColor: "rgba(120,95,75,0.07)", padding: 12, paddingBottom: 16 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>
        {shown.map((f, i) => (
          <View key={f.user_id} style={{ width: "47.5%", marginTop: i % 2 ? 12 : 0 }}>
            <DropNote f={format ? { ...f, body: format(f.body) } : f} i={i} width="auto" onHold={onHold ? () => onHold(f) : undefined} />
          </View>
        ))}
      </View>
      {more > 0 ? <T size={12.5} weight="bold" center style={{ marginTop: 12, opacity: 0.6 }}>and {more} more</T> : null}
    </View>
  );
}


/** A this-or-that day as ONE board: split down the middle, each side its answer, its share, and the friends who
 *  picked it pinned underneath. (it was a tally and then a separate wall of notes, Dec 20) */
export function SplitBoard({ options, tally, mine, friends }: { options: string[]; tally: Record<string, number> | null; mine: string | null; friends: DropFriend[] }) {
  const c = useColors();
  const total = Object.values(tally ?? {}).reduce((x, y) => x + y, 0);
  return (
    <Whiteboard>
      {options.slice(0, 2).map((o, i) => {
        const n = tally?.[o] ?? 0, pct = total ? Math.round((n / total) * 100) : 0, me_ = mine === o;
        const who = friends.filter((f) => f.body === o);
        const side = sideColors(c, i);
        return (
          <View key={o} style={{ flex: 1, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 14, gap: 10 }}>
            <View style={{ gap: 3 }}>
              <T size={18} weight="display" color={BOARD_INK} asis lines={2} style={{ lineHeight: 22 }}>{o}</T>
              {/* underlined in that side's marker */}
              <View style={{ height: 3, width: "70%", borderRadius: 2, backgroundColor: MARKER[i], transform: [{ rotate: i ? "0.8deg" : "-0.8deg" }] }} />
              <T size={12.5} weight="bold" color="rgba(59,47,42,0.62)" style={{ marginTop: 3 }}>{pct}% · {n}{me_ ? " · you" : ""}</T>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {who.slice(0, 9).map((f) => (
                <Pressable key={f.user_id} accessibilityRole="button" accessibilityLabel={f.user.full_name} onPress={() => showDropCard({ user: f.user, body: f.body })} style={{ alignItems: "center", width: 44, gap: 2 }}>
                  <View style={{ borderRadius: 20, borderWidth: 2, borderColor: side.bg }}><Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={34} /></View>
                  <T size={10.5} weight="bold" color="rgba(59,47,42,0.62)" asis lines={1}>{f.user.full_name.split(" ")[0]}</T>
                </Pressable>
              ))}
              {who.length > 9 ? <T size={12} weight="bold" color="rgba(59,47,42,0.62)" style={{ alignSelf: "center" }}>+{who.length - 9}</T> : null}
              {!who.length ? <T size={12} color="rgba(59,47,42,0.45)">no friends here yet</T> : null}
            </View>
          </View>
        );
      })}
    </Whiteboard>
  );
}
