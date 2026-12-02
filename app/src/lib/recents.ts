import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { track } from "./track";

/** Recent searches, kept on this device only. One list shared by every search box. */
export function useRecents(key = "rally.searches") {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(key).then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, [key]);
  const keep = (list: string[]) => { setRecent(list); AsyncStorage.setItem(key, JSON.stringify(list)).catch(() => {}); };
  const remember = (q: string) => { const t = q.trim().toLowerCase(); if (t.length > 1 && t !== recent[0]) track("search", { q: t.slice(0, 60) });
    if (t.length > 1) keep([t, ...recent.filter((r) => r !== t)].slice(0, 6)); };
  return { recent, remember, clear: () => keep([]) };
}
