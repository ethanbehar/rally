// The admin and moderator tools. They're big and almost nobody opens them, so they load only when someone does
// instead of riding along in every student's first download.
import { lazy, Suspense } from "react";
import SettingsHost from "@/components/SettingsHost";
import { useWide } from "@/lib/wide";
import { Loading, Screen } from "@/components/ui";

const AdminScreen = lazy(() => import("@/components/AdminScreen"));

export default function Admin() {
  if (useWide()) return <SettingsHost start={{ tab: "todo" }} />;
  return <Suspense fallback={<Screen full="pop" title="admin"><Loading /></Screen>}><AdminScreen /></Suspense>;
}
