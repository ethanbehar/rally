// Stripe on the phone. The web build gets pay.web.tsx instead, because Stripe's
// React Native library only exists on iOS and Android.
export { StripeProvider, useStripe } from "@stripe/stripe-react-native";
export { useStripeIdentity } from "@stripe/stripe-identity-react-native";
export const paymentsAvailable = true;
