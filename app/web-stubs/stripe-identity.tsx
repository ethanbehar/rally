// Stripe Identity on the web: the phone build opens Stripe's native scanner; here we send the person to
// Stripe's own verification page, which uses the camera in the browser and brings them back when done.
import { useState } from "react";

export function useStripeIdentity(get: () => Promise<unknown>) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Idle");
  const present = async () => {
    setLoading(true);
    try {
      const s = (await get()) as { url?: string | null };
      if (s?.url) window.location.assign(s.url);
      else setStatus("FlowFailed");
    } catch {
      setStatus("FlowFailed");
    } finally { setLoading(false); }
  };
  return { status, present, loading };
}
