// Stripe on the phone. In the web build, metro.config.js swaps Stripe's phone-only
// libraries for the stand-ins in web-stubs/, where the card sheet and ID scan say
// "this part works in the iPhone app".
import { Platform } from "react-native";
export { StripeProvider, useStripe } from "@stripe/stripe-react-native";
export { useStripeIdentity } from "@stripe/stripe-identity-react-native";
export const paymentsAvailable = Platform.OS !== "web";
