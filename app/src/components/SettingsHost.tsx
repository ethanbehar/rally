// Settings and admin are one popup on a computer. Going from one to the other only changes what's inside it: both stay
// put once they've been opened, so nothing closes, opens again or flashes.
import { router, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { View } from "react-native";
import { Framed, Loading, Screen } from "@/components/ui";
import { host, SpotCtx, type Spot } from "@/lib/settingsHost";

const Settings = lazy(() => import("../../app/settings").then((m) => ({ default: m.SettingsIn }))), Admin = lazy(() => import("@/components/AdminScreen"));
export default function SettingsHost({ start }: { /** where it opens when the address doesn't say */ start: Spot }) {
  const q = useLocalSearchParams<{ open?: string; tab?: string; as?: string }>();
  const [spot, setSpot] = useState<Spot>(() => (q.open ? { open: q.open } : q.tab || q.as ? { tab: q.tab, as: q.as } : start)), [, later] = useTransition();
  const admin = spot.open === undefined, been = useRef({ admin: false, settings: false }); been.current[admin ? "admin" : "settings"] = true;
  const go = (s: Spot) => { later(() => setSpot(s)); router.setParams({ open: s.open, tab: s.tab, as: s.as } as never); };
  useEffect(() => { host.go = go; return () => { if (host.go === go) host.go = undefined; }; });
  const part = (on: boolean, x: ReactNode) => <View style={on ? { flex: 1 } : { display: "none" }}><SpotCtx.Provider value={{ spot, on }}>{x}</SpotCtx.Provider></View>;
  return (
    <Screen full="pop" scroll={false} width={0}><Framed.Provider value><Suspense fallback={<Loading />}>
      {been.current.settings ? <View key="s" style={admin ? { display: "none" } : { flex: 1 }}>{part(!admin, <Settings />)}</View> : null}
      {been.current.admin ? <View key="a" style={admin ? { flex: 1 } : { display: "none" }}>{part(admin, <Admin />)}</View> : null}
    </Suspense></Framed.Provider></Screen>);
}
