import { router } from "expo-router";
import { Button, Screen, T } from "@/components/ui";
export default function StripeDone() {
  return (
    <Screen title="bank connected">
      <T size={15}>you're set up to cash out. head back to rally to cash out your rally balance.</T>
      <Button label="back to rally" onPress={() => router.replace("/cash-out")} />
    </Screen>
  );
}
