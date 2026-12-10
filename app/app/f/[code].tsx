// The QR code on a printed flyer: rallyu.app/f/<code> opens that flyer's event (signed in or not), counted as from
// a flyer. A code whose event isn't up yet, or was taken down, lands on the home page.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Loading } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function FlyerCode() {
  const { code } = useLocalSearchParams<{ code: string }>();
  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("flyer_event", { code: String(code ?? "").toLowerCase() });
      router.replace((data ? `/e/${data}?s=flyer` : "/") as never);
    })().catch(() => router.replace("/" as never));
  }, [code]);
  return <Loading />;
}
