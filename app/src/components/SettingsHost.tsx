// Settings on a computer: one popup, and going from one part to another only changes what's inside it.
import { router, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useEffect, useState, useTransition } from "react";
import { Framed, Loading, Screen } from "@/components/ui";
import { host, SpotCtx, type Spot } from "@/lib/settingsHost";

const Settings = lazy(() => import("../../app/settings").then((m) => ({ default: m.SettingsIn })));
export default function SettingsHost({ start }: { /** where it opens when the address doesn't say */ start: Spot }) {
  const q = useLocalSearchParams<{ open?: string }>();
  const [spot, setSpot] = useState<Spot>(() => (q.open ? { open: q.open } : start)), [, later] = useTransition();
  const go = (s: Spot) => { later(() => setSpot(s)); router.setParams({ open: s.open } as never); };
  useEffect(() => { host.go = go; return () => { if (host.go === go) host.go = undefined; }; });
  return <Screen full="pop" scroll={false} width={0}><Framed.Provider value><Suspense fallback={<Loading />}><SpotCtx.Provider value={{ spot, on: true }}><Settings /></SpotCtx.Provider></Suspense></Framed.Provider></Screen>;
}
