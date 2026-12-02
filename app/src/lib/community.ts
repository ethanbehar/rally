// The town community is a whole other app for admins: switching to it takes over the screen the way viewing NYU
// does, and you switch back from the same dropdown. Remembered on this phone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const KEY = "rally.community";
let on = false;
const subs = new Set<(v: boolean) => void>();
AsyncStorage.getItem(KEY).then((v) => { if (v === "1") { on = true; subs.forEach((f) => f(true)); } }).catch(() => {});
export function setCommunityMode(v: boolean) {
  on = v; subs.forEach((f) => f(v));
  (v ? AsyncStorage.setItem(KEY, "1") : AsyncStorage.removeItem(KEY)).catch(() => {});
}
export function useCommunityMode() {
  const [v, setV] = useState(on);
  useEffect(() => { subs.add(setV); setV(on); return () => { subs.delete(setV); }; }, []);
  return v;
}
