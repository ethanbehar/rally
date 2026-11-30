import { router } from "expo-router";
import { Button, Screen, T } from "@/components/ui";
export default function StripeRefresh() {
  return (
    <Screen title="almost there">
      <T size={15}>that link expired. open cash out in rally to pick up where you left off.</T>
      <Button label="back to rally" onPress={() => router.replace("/cash-out")} />
    </Screen>
  );
}
