// The one settings popup, if it's open: anything that wants a part of settings or admin turns it to that part instead of
// opening another one on top.
import { createContext, useContext } from "react";
import { router, useLocalSearchParams } from "expo-router";

/** a part of settings (`open`), or a page of admin (`tab`) */
export type Spot = { open?: string; tab?: string; as?: string };
export const host: { go?: (s: Spot) => void } = {};
export const SpotCtx = createContext<{ spot: Spot; /** it's the half that's showing */ on: boolean } | null>(null);
/** where in settings or admin we are: the popup's own place, or the address on a phone */
export function useSpot(): { spot: Spot; on: boolean } { const q = useLocalSearchParams<{ open?: string; tab?: string; as?: string }>(), x = useContext(SpotCtx); return x ?? { spot: q, on: true }; }
export const openSettings = (open: string) => { if (host.go) host.go({ open }); else router.push(`/settings?open=${open}` as never); };
