import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Avatar, T } from "./ui";

type Clubs = { count: number; clubs: { id: string; name: string; logo_path: string | null; color: string | null }[] };

/** "7 clubs at RPI are already on rally", with their logos: shown to an officer on a claim link and on the early
 *  screen, so they can see they aren't the first. Only clubs with a real owner count (never the pages the rally team
 *  made that are still waiting), and it stays hidden until there are three, so it never reads as empty. */
export function ClubsHere({ schoolId, school, skip, words = "already" }: { schoolId?: string | null; school?: string | null; /** the club being claimed: not counted */ skip?: string | null; /** "already" on a claim link, "also" once you're in */ words?: "already" | "also" }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["claimedClubs", schoolId, skip], enabled: !!schoolId, staleTime: 5 * 60_000,
    queryFn: async () => ((await supabase.rpc("claimed_clubs", { school: schoolId, skip: skip ?? null })).data ?? null) as Clubs | null });
  const d = q.data;
  if (!d || d.count < 3) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`See the clubs on rally${school ? ` at ${school}` : ""}`} onPress={() => router.push("/clubs" as never)} style={({ pressed }) => ({ gap: 10, opacity: pressed ? 0.7 : 1 })}>
      <T size={14.5} weight="bold" asis>{d.count} {words === "also" ? "other " : ""}clubs{school ? ` at ${school}` : ""} are {words} on rally</T>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {d.clubs.slice(0, 7).map((o, i) => (
          <View key={o.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 13, borderWidth: 2, borderColor: c.bg }}>
            <Avatar name={o.name} path={o.logo_path} size={38} square bg={o.color ?? undefined} />
          </View>
        ))}
        <T size={13} weight="bold" color={c.muted2} style={{ marginLeft: 10 }}>see them</T>
      </View>
    </Pressable>
  );
}
