import { router } from "expo-router";
import { Linking, Platform, ScrollView, View } from "react-native";
import { Button, Row, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

const APP_STORE = process.env.EXPO_PUBLIC_APP_STORE_URL ?? "https://apps.apple.com/app/idYOUR_APP_ID";

/** The website's front page for signed-out visitors. */
export default function Welcome() {
  const c = useColors();
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 24, gap: 40 }}>
      <View style={{ width: "100%", maxWidth: 980, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T size={30} weight="display">rally</T>
        <Row>
          <T size={14} weight="bold" onPress={() => router.push("/privacy")}>privacy</T>
          <T size={14} weight="bold" onPress={() => router.push("/support")}>support</T>
        </Row>
      </View>
      <View style={{ maxWidth: 720, gap: 18, alignItems: "center", paddingVertical: 40 }}>
        <T size={52} weight="display" center style={{ lineHeight: 58 }}>everything happening on campus, in one place</T>
        <T size={18} color={c.muted2} center>events, your orgs and their chats, friends on the map, and paid tasks from students nearby. made for students, by students.</T>
        <Row>
          <Button label="get the app" onPress={() => Linking.openURL(APP_STORE)} />
          {Platform.OS === "web" ? <Button kind="outline" label="sign in on the web" onPress={() => router.push("/sign-in")} /> : null}
        </Row>
        <T size={13} color={c.muted}>you'll need your school email</T>
        <T size={14} weight="bold" style={{ textDecorationLine: "underline" }} onPress={() => router.push("/visit/RPI")}>not a student yet? see what's on at RPI</T>
      </View>
      <View style={{ width: "100%", maxWidth: 980, flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
        {[
          ["see what's on", "every event at your school, with which friends are going"],
          ["run your org", "chats, events, dues and attendance without five different apps"],
          ["make some money", "quick paid tasks from students nearby · paid when they confirm"],
          ["find your people", "friends on the map, only the ones you choose"],
        ].map(([h, s]) => (
          <View key={h} style={{ width: 230, padding: 18, borderRadius: 18, backgroundColor: c.card, gap: 6 }}>
            <T size={18} weight="display">{h}</T>
            <T size={14} color={c.muted2}>{s}</T>
          </View>
        ))}
      </View>
      <T size={12} color={c.faint}>© {new Date().getFullYear()} rally</T>
    </ScrollView>
  );
}
