// The daily drop's look: friends' answers as little sticky notes, a bit crooked, like ones stuck on a dorm door.
// Until you answer, the notes show who wrote them and keep the words blurred.
import { router } from "expo-router";
import { useState } from "react";
import { FlagSheet, type FlagTarget } from "./FlagSheet";
import { Image } from "expo-image";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { Avatar, T } from "./ui";
import { useColors } from "@/lib/theme";

export type DropFriend = { id?: string; user_id: string; body: string; user: { id: string; full_name: string; avatar_path: string | null } };
const TILT = [-2.2, 1.6, -1.1, 2.3, -1.7, 1.1];

export function DropNote({ f, i, hidden, mine, width = 148, photo, onHold }: { f: DropFriend; i: number; hidden?: boolean; mine?: boolean; width?: number | "auto"; /** the body is a photo (photo of the week) */ photo?: boolean; onHold?: () => void }) {
  const c = useColors();
  const bg = mine ? c.card : [c.pinkLight, c.blue, c.sage, c.lav, c.tan][i % 5];
  return (
    <Pressable disabled={hidden || mine} onPress={() => router.push(`/u/${f.user_id}`)} delayLongPress={320} onLongPress={onHold}
      style={({ pressed }) => ({ width: width === "auto" ? undefined : width, minHeight: 96, padding: 11, gap: 7, borderRadius: 6, backgroundColor: bg,
        borderWidth: mine ? 1.5 : 0, borderColor: c.ink, transform: [{ rotate: `${TILT[i % TILT.length]}deg` }, { scale: pressed ? 0.97 : 1 }],
        shadowColor: "#3a2a20", shadowOpacity: 0.12, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 2 })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={20} />
        <T size={12.5} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{mine ? "you" : f.user.full_name.split(" ")[0]}</T>
      </View>
      {photo ? (
        <View style={{ height: 96, borderRadius: 3, overflow: "hidden", backgroundColor: c.soft }}>
          <Image source={{ uri: publicUrl("media", f.body)! }} style={[{ width: "100%", height: "100%" }, hidden ? (Platform.OS === "web" ? ({ filter: "blur(9px)" } as object) : null) : null]} contentFit="cover" blurRadius={hidden && Platform.OS !== "web" ? 24 : 0} />
        </View>
      ) : (
        <View style={hidden ? (Platform.OS === "web" ? ({ filter: "blur(5px)", userSelect: "none" } as object) : { opacity: 0.12 }) : undefined}>
          <T size={14} asis lines={hidden ? 2 : 4} style={{ lineHeight: 18 }}>{f.body}</T>
        </View>
      )}
    </Pressable>
  );
}

/** A row of notes you can slide through. */
export function DropNotesRow({ friends, hidden, mine, empty, photo }: { friends: DropFriend[]; hidden?: boolean; mine?: DropFriend | null; empty?: string; photo?: boolean }) {
  const c = useColors();
  const [flag, setFlag] = useState<FlagTarget>(null);
  return (
    <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 8, gap: 10, alignItems: "flex-start" }}>
      {mine ? <DropNote f={mine} i={5} mine photo={photo} /> : null}
      {friends.map((f, i) => <DropNote key={f.user_id} f={f} i={i} hidden={hidden} photo={photo} onHold={!photo && f.id ? () => setFlag({ type: "drop", id: f.id!, userId: f.user_id, name: f.user.full_name }) : undefined} />)}
      {!friends.length ? (
        <View style={{ width: 148, minHeight: 96, padding: 11, borderRadius: 6, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.grey2, justifyContent: "center", transform: [{ rotate: "1.4deg" }] }}>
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
