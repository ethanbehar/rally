import { schoolKey } from "@/lib/schoolKey";
import { useLocalSearchParams } from "expo-router";
import { ClubDirectory } from "@/components/site/Clubs";
import SITE from "@/generated/site.json";

/** Prebuild a page for every school's directory, so search engines see each one. */
export function generateStaticParams() {
  return (SITE as { short: string }[]).map((s) => ({ school: schoolKey(s.short) }));
}
export default function SchoolClubs() {
  const { school } = useLocalSearchParams<{ school: string }>();
  return <ClubDirectory school={String(school ?? "")} />;
}
