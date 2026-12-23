// "book someone" moved into the services page (Dec 22): one place for anyone you can book, by date or by time slot.
// Old links land there, on the matching kind.
import { Redirect, useLocalSearchParams } from "expo-router";

const TO: Record<string, string> = { dj: "music", photographer: "photo", videographer: "photo", tutor: "tutoring", other: "other" };
export default function BookSomeone() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <Redirect href={(kind && TO[kind] ? `/services?cat=${TO[kind]}` : "/services") as never} />;
}
