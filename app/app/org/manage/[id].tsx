// The club's settings, members, dues and check-ins used to be a page of their own. They're in the club dashboard now;
// old links (notifications, reminders, saved addresses) land on the right part of it.
import { Redirect, useLocalSearchParams } from "expo-router";
const TO: Record<string, string> = { people: "members&sub=roles", dues: "money&sub=dues", attendance: "events&sub=attendance", rush: "members&sub=rush", overview: "settings&sub=welcome" };
export default function Manage() {
  const { id, tab, handoff } = useLocalSearchParams<{ id: string; tab?: string; handoff?: string }>();
  return <Redirect href={`/org/workspace/${id}?tab=${handoff === "1" ? "members&sub=roles&handoff=1" : TO[tab ?? ""] ?? "settings"}` as never} />;
}
