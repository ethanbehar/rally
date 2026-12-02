// In the phone apps a missing page is just a short note with a way home.
import { Link } from "expo-router";
import { Screen, T } from "@/components/ui";
export default function NotFoundSite() {
  return (
    <Screen title="not found">
      <T size={15}>that page doesn't exist.</T>
      <Link href="/"><T size={15} weight="bold">go home</T></Link>
    </Screen>
  );
}
