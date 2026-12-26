import { useSyncExternalStore } from "react";
import * as api from "@/lib/api";

/** Your own pictures for friends, by their id. Loaded once after sign-in and kept here (not in each Avatar), so every
 *  profile picture in the app can check it for free. Only you ever see these. */
let map: Record<string, string> = {};
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
export async function loadFriendPics() { try { map = await api.myFriendPics(); tell(); } catch { /* signed out, or offline: keep what we have */ } }
export function setFriendPicLocal(id: string, path: string | null) { map = { ...map }; if (path) map[id] = path; else delete map[id]; tell(); }
export function clearFriendPics() { map = {}; tell(); }
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** The picture you chose for this person, if you chose one. */
export const useFriendPic = (id?: string | null) => useSyncExternalStore(sub, () => (id ? map[id] ?? null : null), () => null);
