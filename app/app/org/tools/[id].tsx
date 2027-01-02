// The org's page tools, inbox, announcements and channels are in the club dashboard now. Old links land there.
import { Redirect, useLocalSearchParams } from "expo-router";
const TO: Record<string, string> = { page: "settings&sub=page", inbox: "inbox", announce: "inbox&sub=announce", channels: "settings&sub=channels", insights: "home&sub=insights" };
export default function Tools() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  return <Redirect href={`/org/workspace/${id}?tab=${TO[tab ?? ""] ?? "settings"}` as never} />;
}
