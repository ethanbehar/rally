// The admin and moderator tools. They're big and almost nobody opens them, so they load only when someone does
// instead of riding along in every student's first download. A dashboard of its own, in a popup on a computer.
import { lazy, Suspense, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Loading, Screen, SoftTabs } from "@/components/ui";
import { host, SpotCtx, type Spot } from "@/lib/settingsHost";
import { useWide } from "@/lib/wide";

const AdminScreen = lazy(() => import("@/components/AdminScreen"));

export default function Admin() {
  const wide = useWide(), q = useLocalSearchParams<{ tab?: string; as?: string }>(), [spot, setSpot] = useState<Spot>({ tab: q.tab, as: q.as });
  // a link to one of its pages while it's already open
  useEffect(() => { setSpot({ tab: q.tab, as: q.as }); }, [q.tab, q.as]);
  // in the popup, going between pages turns this one: another address would open a second popup, and changing only the address
  // didn't redraw it. a phone keeps an address for each page, so back goes to the list
  useEffect(() => { if (!wide) return; const was = host.go, go = (s: Spot) => { if (s.open !== undefined) { router.replace(`/settings?open=${s.open}` as never); return; } setSpot({ tab: s.tab, as: s.as }); };
    host.go = go; return () => { if (host.go === go) host.go = was; }; }, [wide]);
  const page = <SoftTabs.Provider value="all"><Suspense fallback={<Screen full="pop" title="admin"><Loading /></Screen>}><AdminScreen /></Suspense></SoftTabs.Provider>;
  return wide ? <SpotCtx.Provider value={{ spot, on: true }}>{page}</SpotCtx.Provider> : page;
}
