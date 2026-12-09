// Notifications open as the bell's panel on home. This page is for links into the app (a push tapped, an old link):
// the same panel, as a page.
import { router } from "expo-router";
import { Screen } from "@/components/ui";
import { YouPanel } from "@/components/YouPanel";

export default function Notifications() {
  return (
    <Screen title="you">
      <YouPanel go={(to) => router.push(to as never)} />
    </Screen>
  );
}
