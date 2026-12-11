// Where you are, only if you've already said yes to location: the feed never asks for it. Read once and kept a few
// minutes. Used to tell whether a task is close enough to get the big card.
import { useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";
import { Platform } from "react-native";
import { lastSpot } from "@/lib/location";

async function quiet(): Promise<{ lat: number; lng: number } | null> {
  try {
    // the web never reads location on its own (iOS asks again every launch): the last spot you shared, if recent
    if (Platform.OS === "web") return lastSpot(30);
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const p = (await Location.getLastKnownPositionAsync({ maxAge: 300_000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  } catch { return null; }
}

export const useHereQuiet = () => useQuery({ queryKey: ["hereQuiet"], queryFn: quiet, staleTime: 300_000 }).data ?? null;

/** Walking minutes between two spots (about 80 m a minute, a little extra for not walking in a straight line). */
export const walkMin = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.max(1, Math.round((Math.hypot((a.lat - b.lat) * 111000, (a.lng - b.lng) * 82000) * 1.25) / 80));
