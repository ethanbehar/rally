// The admin and moderator tools. They're big and almost nobody opens them, so they load only when someone does
// instead of riding along in every student's first download.
import { lazy, Suspense } from "react";
import { Loading, Screen } from "@/components/ui";

const AdminScreen = lazy(() => import("@/components/AdminScreen"));

export default function Admin() {
  return <Suspense fallback={<Screen full="pop" title="admin"><Loading /></Screen>}><AdminScreen /></Suspense>;
}
