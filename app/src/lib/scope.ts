// Rally used to have a separate "town" side. Places now live inside your school's side (the passport), so the
// scope is always the school; the hooks stay so older screens keep working.
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Scope = "school" | "town";
AsyncStorage.removeItem("rally.scope").catch(() => {});
export function setScope(_s: Scope) { /* there's only the school now */ }
export const getScope = (): Scope => "school";
export function useScope(): Scope { return "school"; }
// the town post sheet is still how you check in somewhere: "check in" opens its place picker
let opener: (() => void) | null = null;
let checkIn: (() => void) | null = null;
export const onTownPost = (f: (() => void) | null) => { opener = f; };
export const openTownPost = () => opener?.();
export const onCheckIn = (f: (() => void) | null) => { checkIn = f; };
export const openCheckIn = () => checkIn?.();
