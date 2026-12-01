// Stripe on the phone. In the web build, metro.config.js swaps Stripe's phone-only
// libraries for the stand-ins in web-stubs/, which open Stripe's web card form and web ID check instead.
import { Platform } from "react-native";
export { StripeProvider, useStripe } from "@stripe/stripe-react-native";
export { useStripeIdentity } from "@stripe/stripe-identity-react-native";
// on the web the card form is Stripe's web checkout, which needs the publishable key at build time
export const paymentsAvailable = Platform.OS !== "web" || !!process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;
