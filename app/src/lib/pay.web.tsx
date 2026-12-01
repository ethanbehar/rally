// Web stand-ins for Stripe's phone library: the card sheet and the ID scan only run in the iPhone app.
import type { ReactNode } from "react";

const notHere = { code: "Failed", message: "this part works in the iPhone app · open rally on your phone" };

export const paymentsAvailable = false;
export function StripeProvider({ children }: { children: ReactNode; publishableKey?: string; merchantIdentifier?: string; urlScheme?: string }) {
  return <>{children}</>;
}
export function useStripe() {
  return {
    initPaymentSheet: async (_o: unknown) => ({ error: notHere as { code: string; message: string } | undefined }),
    presentPaymentSheet: async () => ({ error: notHere as { code: string; message: string } | undefined }),
  };
}
export function useStripeIdentity(_get: () => Promise<unknown>) {
  return { status: "Idle" as string, present: () => {}, loading: false };
}
