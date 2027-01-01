import { useSyncExternalStore } from "react";
/** Finding friends is a popup over wherever you are, not a page to go to (components/FriendsPop.tsx). */
const s = { on: false, subs: new Set<() => void>() };
const set = (v: boolean) => { if (s.on === v) return; s.on = v; s.subs.forEach((f) => f()); };
export const openFriends = () => set(true), closeFriends = () => set(false);
export const useFriendsPop = () => useSyncExternalStore((f) => { s.subs.add(f); return () => { s.subs.delete(f); }; }, () => s.on, () => false);
