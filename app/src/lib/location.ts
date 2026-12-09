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
    await Location.startLocationUpdatesAsync(BG_TASK, {
      accuracy: Location.Accuracy.Balanced,
      distanceInterval: 50,
      deferredUpdatesInterval: 60_000,
      pausesUpdatesAutomatically: true,
      showsBackgroundLocationIndicator: false,
    }).catch(() => {});
    return "always";
  }
  return "while_using";
}

export async function currentSpot(): Promise<{ lat: number; lng: number } | null> {
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    await setMyLocation(p.coords.latitude, p.coords.longitude).catch(() => {});
    return { lat: p.coords.latitude, lng: p.coords.longitude };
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
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return null;
  }
}

/** Roughly where you are, only if you've already allowed location: never asks, never shares it with anyone.
 *  Used to tell whether a task is a short walk away. */
export async function quietSpot(): Promise<{ lat: number; lng: number } | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const p = (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  } catch {
    return null;
  }
}
