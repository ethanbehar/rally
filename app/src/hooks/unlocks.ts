import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import * as api from "@/lib/api";
import type { IconName } from "@/components/Icon";

/** What each unlock turns on, in the words the app uses for it. One list, used by the full-screen moment, the path
 *  sheet and the locked screen, so they never disagree. */
export const UNLOCKS: Record<api.UnlockKey, { title: string; line: string; go: string; goLabel: string; pose: "party" | "awake" | "scarf" | "hoodie"; items: { icon: IconName; name: string; sub: string }[] }> = {
  drop: { title: "the daily drop", line: "one question a day, for everyone here", go: "/", goLabel: "see today's", pose: "awake", items: [
    { icon: "ask", name: "the daily question", sub: "everyone answers the same one" },
    { icon: "polaroid", name: "photo of the week", sub: "send one in, vote on the weekend" }] },
  people: { title: "your people", line: "enough of you to find each other", go: "/social", goLabel: "find them", pose: "scarf", items: [
    { icon: "star", name: "interest chats", sub: "a chat for everything you're into" },
    { icon: "pushpin", name: "class boards", sub: "your class year's own pinboard" }] },
  tasks: { title: "tasks", line: "pay someone here to do the thing", go: "/compose?kind=task", goLabel: "post one", pose: "hoodie", items: [
    { icon: "dollar", name: "paid tasks", sub: "post one, take one, get paid" },
    { icon: "box", name: "the move-out swap", sub: "pass things on when the year ends" }] },
  campus: { title: "the whole campus", line: "big enough for the big stuff", go: "/campus", goLabel: "look around", pose: "party", items: [
    { icon: "flag", name: "traditions", sub: "the things everyone does once" },
    { icon: "compass", name: "quests and the egg hunt", sub: "things hidden around campus" },
    { icon: "film", name: "the semester recap", sub: "your term, looked back on" },
    { icon: "people", name: "find people", sub: "everyone here, by class and interest" }] },
};
export const UNLOCK_ORDER: api.UnlockKey[] = ["drop", "people", "tasks", "campus"];

const CACHE = "rally.unlocks";
let cached: api.Unlocks | null | undefined;

/** What's on at your school. `on(k)` is what every gate asks.
 *  - no answer from the server (offline, or the call isn't there): everything is on, so a hiccup never strips the app
 *  - still loading with nothing remembered: gated things stay hidden for that moment, so they don't flash in and out */
export function useUnlocks() {
  const [seed, setSeed] = useState<api.Unlocks | null | undefined>(cached);
  useEffect(() => { if (cached === undefined) AsyncStorage.getItem(CACHE).then((v) => { cached = v ? JSON.parse(v) : null; setSeed(cached); }).catch(() => { cached = null; setSeed(null); }); }, []);
  const q = useQuery({ queryKey: ["unlocks"], queryFn: async () => { const u = await api.myUnlocks(); if (u) { cached = u; AsyncStorage.setItem(CACHE, JSON.stringify(u)).catch(() => {}); } return u; }, staleTime: 5 * 60_000 });
  const data = q.data ?? (q.isFetched ? null : seed ?? undefined);
  const on = (k: api.UnlockKey) => {
    if (data === null) return true;            // the server didn't say: fail open
    if (data === undefined) return false;      // first load, nothing remembered yet
    if (data.immune) return true;
    const s = (data.steps ?? []).find((x) => x.key === k);
    return !s || s.on;
  };
  const next = data && !data.immune ? (data.steps ?? []).find((s) => !s.on && UNLOCKS[s.key]) ?? null : null;
  return { data: data ?? null, ready: data !== undefined, on, next };
}
