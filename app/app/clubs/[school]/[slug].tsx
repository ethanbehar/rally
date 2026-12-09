import { schoolKey } from "@/lib/schoolKey";
import { useLocalSearchParams } from "expo-router";
import { ClubPage, GreekPage } from "@/components/site/Clubs";
import SITE from "@/generated/site.json";

/** Prebuild a page for every club, so each one can be found by name. */
export function generateStaticParams() {
  return (SITE as { short: string; clubs: { slug: string }[] }[]).flatMap((s) => [{ school: schoolKey(s.short), slug: "greek-life" }, ...s.clubs.map((c) => ({ school: schoolKey(s.short), slug: c.slug }))]);
}
export default function Club() {
  const { school, slug } = useLocalSearchParams<{ school: string; slug: string }>();
  if (slug === "greek-life") return <GreekPage school={String(school ?? "")} />;
  return <ClubPage school={String(school ?? "")} slug={String(slug ?? "")} />;
}
