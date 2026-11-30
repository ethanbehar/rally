import { Link } from "expo-router";
import { Screen, T } from "@/components/ui";
export default function NotFound() {
  return (
    <Screen title="not found">
      <T size={15}>that page doesn't exist.</T>
      <Link href="/"><T size={15} weight="bold">go home</T></Link>
    </Screen>
  );
}
