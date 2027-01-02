// The admin and moderator tools. They're big and almost nobody opens them, so they load only when someone does
// instead of riding along in every student's first download. A dashboard of its own, in a popup on a computer.
import { lazy, Suspense } from "react";
import { Loading, Screen, SoftTabs } from "@/components/ui";

const AdminScreen = lazy(() => import("@/components/AdminScreen"));

export default function Admin() {
  return <SoftTabs.Provider value="all"><Suspense fallback={<Screen full="pop" title="admin"><Loading /></Screen>}><AdminScreen /></Suspense></SoftTabs.Provider>;
}
