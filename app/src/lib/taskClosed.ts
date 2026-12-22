import { useSyncExternalStore } from "react";

/** Tasks you have wrapped up on this phone. A confirmed task keeps its chat in your list, and its circle on the home
 *  page, until you press "done" on it (after saying how it went, or instead of). This is that list of pressed
 *  "done"s. It is kept on the device only: it is a tidy-up, not a record. */
const KEY = "rally.taskClosed";
let cache: string[] | null = null;
const subs = new Set<() => void>();
const read = (): string[] => {
  if (cache) return cache;
  try { cache = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "[]") as string[]; } catch { cache = []; }
  return cache!;
};
export function closeTask(id: string) {
  cache = [...read().filter((x) => x !== id), id].slice(-60);
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export const useClosedTasks = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, read, read);
