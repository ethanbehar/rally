// Web stand-in for Stripe Identity: the ID scan only runs in the iPhone app.
export function useStripeIdentity(_get: () => Promise<unknown>) {
  return { status: "Idle" as string, present: () => {}, loading: false };
}
