/** Is rally taking real card payments yet? True only when the site is built with Stripe's live key. While it's a test
 *  key (before launch paperwork is done), a real card would fail, so paying through rally is switched off for everyone
 *  except admins (who test with Stripe's test cards). It turns on by itself the day the live key is set. (Dec 20) */
export const paymentsLive = (process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "").startsWith("pk_live");
