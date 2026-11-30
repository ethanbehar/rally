import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";
import { savePushToken } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true, shouldShowAlert: true }),
});

/** Ask once, after the person has done something worth notifying about (not on first launch). */
export async function registerForPush(): Promise<boolean> {
  if (Platform.OS === "web" || !Device.isDevice) return false;
  const cur = await Notifications.getPermissionsAsync();
  const st = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!st.granted) return false;
  const token = (await Notifications.getExpoPushTokenAsync()).data;
  await savePushToken(token, Platform.OS === "ios" ? "ios" : "android");
  return true;
}

/** Tapping a notification opens what it's about. */
export function listenForTaps() {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const link = r.notification.request.content.data?.link as string | undefined;
    if (link) router.push(link as never);
  });
  return () => sub.remove();
}
