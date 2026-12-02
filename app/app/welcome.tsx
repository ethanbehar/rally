import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { SiteFooter, SiteNav } from "@/components/Site";
import { T } from "@/components/ui";
import { heroGradient, useColors } from "@/lib/theme";

const CREAM = "#FFFBF2";
const FEATURES: [IconName, string, string][] = [
  ["cal", "everything that's on", "every event at your school in one feed, with which of your friends are going. save it, and you'll get the host's updates if the room changes."],
  ["social", "your orgs, in one place", "each org gets its chats, events, sign-ups, dues and attendance. no more five group chats and a spreadsheet."],
  ["map", "friends on the map", "see which friends are out and where things are happening right now. you choose who sees you, and you can hide in one tap."],
  ["dollar", "get things done", "need a package picked up or help moving a couch? post a task. the money is held when you post and released when you confirm it's done."],
];
const STEPS: [string, string][] = [
  ["sign in with your school email", "we send a 6-digit code. only people with an address at your school get in."],
  ["add the name people know you by", "a photo is optional. join your class space and the orgs you're in."],
  ["see what's on tonight", "save events, message friends, and find out where everyone is."],
];

/** The website's front page for signed-out visitors. */
export default function Welcome() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const wide = width >= 860;
  return (
    <ScrollView style={{ backgroundColor: c.bg }}>
      <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ paddingHorizontal: 24, paddingBottom: 84 }}>
        <SiteNav onDark />
        <View style={{ width: "100%", maxWidth: 860, alignSelf: "center", alignItems: "center", gap: 18, paddingTop: wide ? 70 : 40 }}>
          <T size={wide ? 64 : 42} weight="display" color={CREAM} center style={{ lineHeight: wide ? 70 : 48, textShadowColor: "rgba(60,40,30,0.2)", textShadowRadius: 12 }}>everything happening on campus, in one place</T>
          <T size={wide ? 20 : 17} weight="bold" color={CREAM} center style={{ opacity: 0.96, maxWidth: 640 }}>events, your orgs and their chats, friends on the map, and paid tasks from students nearby. made for students, by students.</T>
          <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap", justifyContent: "center", marginTop: 6 }}>
            <Pressable accessibilityRole="link" onPress={() => router.push("/sign-in")} style={{ height: 54, paddingHorizontal: 26, borderRadius: 27, backgroundColor: CREAM, justifyContent: "center" }}><T size={16} weight="black" color="#4E4440">sign in with your school email</T></Pressable>
            <Pressable accessibilityRole="link" onPress={() => router.push("/visit/RPI")} style={{ height: 54, paddingHorizontal: 26, borderRadius: 27, borderWidth: 2, borderColor: CREAM, justifyContent: "center" }}><T size={16} weight="black" color={CREAM}>see what's on at RPI</T></Pressable>
          </View>
          <T size={13.5} weight="bold" color={CREAM} style={{ opacity: 0.9 }}>live now at Rensselaer Polytechnic Institute · the iPhone app is on its way</T>
          <T size={13} weight="bold" color={CREAM} asis style={{ opacity: 0.9 }}>Rally is a product of Sidetask LLC</T>
        </View>
      </LinearGradient>

      <View style={{ marginTop: -30, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: c.bg, paddingHorizontal: 24, paddingTop: 50, paddingBottom: 70, alignItems: "center", gap: 64 }}>
        <View style={{ width: "100%", maxWidth: 1080, gap: 22 }}>
          <T size={34} weight="display" center>one app for campus life</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
            {FEATURES.map(([icon, title, body]) => (
              <View key={title} style={{ width: wide ? "48%" : "100%", flexGrow: 1, padding: 24, borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
                <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={22} color={c.pinkInk} /></View>
                <T size={22} weight="display">{title}</T>
                <T size={16} color={c.muted2} style={{ lineHeight: 24 }}>{body}</T>
              </View>
            ))}
          </View>
          <T size={15} weight="black" color={c.blueInk} center onPress={() => router.push("/features")}>see everything rally does  ›</T>
          <T size={15} weight="black" color={c.blueInk} center onPress={() => router.push("/schools")}>see every campus on rally  ›</T>
        </View>

        <View style={{ width: "100%", maxWidth: 1080, gap: 22 }}>
          <T size={34} weight="display" center>how it works</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            {STEPS.map(([title, body], i) => (
              <View key={title} style={{ flex: 1, minWidth: 250, padding: 22, borderRadius: 22, backgroundColor: c.soft, gap: 8 }}>
                <T size={34} weight="display" color={c.roseInk}>{i + 1}</T>
                <T size={19} weight="display">{title}</T>
                <T size={15.5} color={c.muted2} style={{ lineHeight: 23 }}>{body}</T>
              </View>
            ))}
          </View>
        </View>

        <View style={{ width: "100%", maxWidth: 1080, flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          <Pressable accessibilityRole="link" onPress={() => router.push("/for-orgs")} style={{ flex: 1, minWidth: 280, padding: 28, borderRadius: 24, backgroundColor: c.blue, gap: 8 }}>
            <T size={26} weight="display">running a club, team or chapter?</T>
            <T size={16} color={c.blueInk} style={{ lineHeight: 24 }}>events with sign-ups and check-in, member lists, dues, elections, meeting notes and a handoff binder for next year's officers.</T>
            <T size={15} weight="black">rally for orgs  ›</T>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => router.push("/safety")} style={{ flex: 1, minWidth: 280, padding: 28, borderRadius: 24, backgroundColor: c.sage, gap: 8 }}>
            <T size={26} weight="display">built to be safe</T>
            <T size={16} color={c.muted2} style={{ lineHeight: 24 }}>school email to get in, an ID check for the verified mark, report and block on everything, and location that only friends you pick can see.</T>
            <T size={15} weight="black">how we keep it safe  ›</T>
          </Pressable>
        </View>

        <View style={{ width: "100%", maxWidth: 760, alignItems: "center", gap: 14 }}>
          <T size={34} weight="display" center>ready when you are</T>
          <T size={16.5} color={c.muted2} center>rally is free for students. all you need is your school email.</T>
          <Pressable accessibilityRole="link" onPress={() => router.push("/sign-in")} style={{ height: 54, paddingHorizontal: 28, borderRadius: 27, backgroundColor: c.ink, justifyContent: "center" }}><T size={16} weight="black" color={c.bg}>get started</T></Pressable>
        </View>
      </View>
      <SiteFooter />
    </ScrollView>
  );
}
