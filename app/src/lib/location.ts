// Live location for the friend map. Foreground updates while the app is open, and
// background updates when the person chose "always" (iOS asks for that separately).
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { setMyLocation } from "./api";

export const BG_TASK = "rally-location";

if (Platform.OS !== "web") {
  TaskManager.defineTask(BG_TASK, async ({ data, error }) => {
    if (error) return;
    const locs = (data as { locations?: Location.LocationObject[] })?.locations;
    const last = locs?.[locs.length - 1];
    if (last) await setMyLocation(last.coords.latitude, last.coords.longitude).catch(() => {});
  });
}

export type LocLevel = "off" | "while_using" | "always";

export async function locationLevel(): Promise<LocLevel> {
  if (Platform.OS === "web") return "off";
  const fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted) return "off";
  const bg = await Location.getBackgroundPermissionsAsync();
  return bg.granted ? "always" : "while_using";
}

/** Ask for location. Friends only see you on the map with "always", so ask for it right after. */
export async function askForLocation(): Promise<LocLevel> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return "off";
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.granted) {
    // easy on the battery, the way Life360 works: no GPS (wifi and cell towers, about a block), an update only after
    // you've moved ~150 m, batched up to every 5 minutes, and nothing at all while you're sitting still (iOS pauses it)
    await Location.startLocationUpdatesAsync(BG_TASK, {
      accuracy: Location.Accuracy.Balanced,
      distanceInterval: 150,
      deferredUpdatesDistance: 300,
      deferredUpdatesInterval: 5 * 60_000,
      activityType: Location.ActivityType.Other,
      pausesUpdatesAutomatically: true,
      showsBackgroundLocationIndicator: false,
    }).catch(() => {});
    return "always";
  }
  return "while_using";
}

// On the web (the home-screen app on an iPhone), asking the browser where you are shows iOS's location prompt again on
// every launch, even after you said yes. So nothing reads your location on its own there: screens that just want a
// good guess use `lastSpot()` (where you were the last time you tapped something that needed it) and only a tap asks.
const LAST = "rally.lastSpot";
type Spot = { lat: number; lng: number };
function remember(s: Spot) { try { if (typeof localStorage !== "undefined") localStorage.setItem(LAST, JSON.stringify({ ...s, t: Date.now() })); } catch { /* private mode */ } }
/** Where you were the last time location was read, if it was within `maxMin` minutes. Never asks. */
export function lastSpot(maxMin = 120): Spot | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const v = JSON.parse(localStorage.getItem(LAST) ?? "null");
    return v && Date.now() - v.t < maxMin * 60_000 ? { lat: v.lat, lng: v.lng } : null;
  } catch { return null; }
}

/** Where you are. With `quiet`, it never shows a permission prompt: on the web it's the last known spot, and in the app
 *  only when location is already allowed. Use quiet for anything that happens on its own when a screen opens. */
export async function currentSpot(opts?: { quiet?: boolean }): Promise<Spot | null> {
  try {
    if (opts?.quiet) {
      if (Platform.OS === "web") return lastSpot();
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) return null;
    }
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const s = { lat: p.coords.latitude, lng: p.coords.longitude };
    remember(s);
    await setMyLocation(s.lat, s.lng).catch(() => {});
    return s;
  } catch {
    return null;
  }
}

export async function stopSharing() {
  if (await TaskManager.isTaskRegisteredAsync(BG_TASK)) await Location.stopLocationUpdatesAsync(BG_TASK).catch(() => {});
}

/** Where you are right now, only to check something (like being at a quest stop). Never shared with anyone. */
export async function hereNow(): Promise<{ lat: number; lng: number } | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    remember({ lat: p.coords.latitude, lng: p.coords.longitude });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  }
}
