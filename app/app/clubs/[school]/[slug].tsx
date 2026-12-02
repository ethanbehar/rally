import { useLocalSearchParams } from "expo-router";
import { ClubPage } from "@/components/site/Clubs";
import SITE from "@/generated/site.json";

/** Prebuild a page for every club, so each one can be found by name. */
export function generateStaticParams() {
  return (SITE as { short: string; clubs: { slug: string }[] }[]).flatMap((s) => s.clubs.map((c) => ({ school: s.short.toLowerCase(), slug: c.slug })));
}
export default function Club() {
  const { school, slug } = useLocalSearchParams<{ school: string; slug: string }>();
  return <ClubPage school={String(school ?? "")} slug={String(slug ?? "")} />;
}
