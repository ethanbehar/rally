// Where to get the rally app. Both are empty until the app is in the stores: with no link for someone's phone, the
// "get the app" banner never shows. To switch the banner on, put the store link here (or set the matching
// EXPO_PUBLIC_ value where the site is built) and deploy. Nothing else needs changing.
export const APP_LINKS = {
  ios: process.env.EXPO_PUBLIC_IOS_APP_URL ?? "",        // https://apps.apple.com/app/…
  android: process.env.EXPO_PUBLIC_ANDROID_APP_URL ?? "", // https://play.google.com/store/apps/details?id=…
};
