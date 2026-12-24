import { router, useLocalSearchParams } from "expo-router";
import { UnlockScreen } from "@/components/Unlocks";
import { UNLOCKS, useUnlocks } from "@/hooks/unlocks";
import type * as api from "@/lib/api";

/** /unlocked?k=tasks plays an unlock's full-screen moment on its own, so the team can see each one (and replay it). */
export default function Unlocked() {
  const p = useLocalSearchParams<{ k?: string }>();
  const u = useUnlocks();
  const k = (p.k && p.k in UNLOCKS ? p.k : "people") as api.UnlockKey;
  const s = u.data?.steps.find((x) => x.key === k);
  return <UnlockScreen k={k} school={u.data?.school} goal={s?.goal} kind={s?.kind} onClose={(go) => (go ? router.replace(go as never) : router.canGoBack() ? router.back() : router.replace("/"))} />;
}
