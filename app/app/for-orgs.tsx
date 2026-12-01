import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Block, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

const TOOLS: [string, string][] = [
  ["events", "post once and it reaches your members and the whole campus. take sign-ups, cap the room, and send updates to everyone who saved it."],
  ["check-in and attendance", "open check-in, show a 4-digit code, and see who came. attendance for every event is kept for you."],
  ["members and roles", "approve join requests, invite people, give officers titles, and remove members when you need to."],
  ["dues", "set what's owed and mark who has paid, so the treasurer isn't chasing a spreadsheet."],
  ["elections", "open a position, let members run, and count secret ballots when you close it."],
  ["notes and handoff", "meeting notes every member can read, and an officers-only binder so next year's board knows how things run."],
  ["rush, for Greek life", "interest sign-ups only your officers can see, invitations, bids and bid day."],
  ["a dashboard for your laptop", "requests, upcoming events, attendance and dues side by side."],
];

export default function ForOrgs() {
  const c = useColors();
  return (
    <SitePage title="rally for orgs" lead="clubs, teams, chapters and campus offices: run it all from one place, free.">
      <Block title="what you get">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {TOOLS.map(([title, body]) => (
            <View key={title} style={{ width: "48%", minWidth: 250, flexGrow: 1, padding: 18, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 6 }}>
              <T size={18} weight="display">{title}</T>
              <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>{body}</T>
            </View>
          ))}
        </View>
      </Block>
      <Block title="how to start">
        <P>sign in with your school email, get the verified check, and choose "start an org" on the campus tab. new orgs are reviewed before they appear, usually within a day. official campus offices get a verified mark and can post news.</P>
      </Block>
      <Block title="what it costs">
        <P>nothing. rally is free for students and for student organizations.</P>
      </Block>
      <Pressable accessibilityRole="link" onPress={() => router.push("/sign-in")} style={{ alignSelf: "flex-start", height: 52, paddingHorizontal: 26, borderRadius: 26, backgroundColor: c.ink, justifyContent: "center" }}><T size={16} weight="black" color={c.bg}>start your org</T></Pressable>
    </SitePage>
  );
}
