// Which side of Rally you're looking at: your school, or the town around it. Remembered on this phone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

export type Scope = "school" | "town";
let scope: Scope = "school";
const subs = new Set<() => void>();
AsyncStorage.getItem("rally.scope").then((v) => { if (v === "town") { scope = "town"; subs.forEach((f) => f()); } }).catch(() => {});
export function setScope(s: Scope) { if (s === scope) return; scope = s; AsyncStorage.setItem("rally.scope", s).catch(() => {}); subs.forEach((f) => f()); }
export const getScope = () => scope;
export function useScope(): Scope {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => scope, () => "school" as Scope);
}
// the + button on the town side opens "post to <town>"; the sheet lives with the tabs and listens here
let opener: (() => void) | null = null;
export const onTownPost = (f: (() => void) | null) => { opener = f; };
export const openTownPost = () => opener?.();
