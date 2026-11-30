import { Linking } from "react-native";
import { Button, Screen, T } from "@/components/ui";

export default function Support() {
  const email = `support@${process.env.EXPO_PUBLIC_DOMAIN ?? "YOUR_DOMAIN"}`;
  return (
    <Screen title="help & support">
      <T size={15}>something not working, a problem with a task, or a safety concern? email us and a real person answers, usually the same day.</T>
      <Button label={email} onPress={() => Linking.openURL(`mailto:${email}`)} />
    </Screen>
  );
}
