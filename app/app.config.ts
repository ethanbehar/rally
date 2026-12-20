import type { ExpoConfig } from "expo/config";

const domain = process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app";
const bundleId = process.env.IOS_BUNDLE_ID ?? "app.rallyu.rally";

const config: ExpoConfig = {
  name: "rally",
  slug: "rally",
  scheme: "rally",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: false,
    associatedDomains: [`applinks:${domain}`, `webcredentials:${domain}`],
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        "rally shows what's happening near you and lets friends you choose see where you are.",
      NSLocationAlwaysAndWhenInUseUsageDescription:
        "With “Always”, friends you share with still see you on the map when rally is closed. You can turn this off anytime.",
      NSCameraUsageDescription: "Take a profile photo, a photo for a pin, or proof that a task is done.",
      NSPhotoLibraryUsageDescription: "Pick photos and videos for your profile, posts, events and chats.",
      NSContactsUsageDescription: "rally checks your contacts to find friends who are already here. Numbers are scrambled on your phone first and are never stored.",
      UIBackgroundModes: ["location", "remote-notification"],
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
      ],
    },
  },
  android: { package: process.env.ANDROID_PACKAGE ?? "app.rallyu.rally" },
  web: { bundler: "metro", output: "static", favicon: "./assets/favicon.png" },
  plugins: [
    "expo-router",
    "expo-font",
    ["expo-splash-screen", { image: "./assets/splash.png", resizeMode: "contain", backgroundColor: "#faf6ee" }],
    ["expo-location", { isIosBackgroundLocationEnabled: true }],
    ["expo-image-picker", { cameraPermission: "Take a profile photo, a pin photo, or proof that a task is done." }],
    ["expo-contacts", { contactsPermission: "rally checks your contacts to find friends who are already here. Numbers are scrambled on your phone first and are never stored." }],
    "expo-video",
    ["expo-calendar", { calendarPermission: "Link your calendar so events you save in rally show up there and your busy times show in your week." }],
    ["expo-notifications", { color: "#C2737B" }],
    ["@stripe/stripe-react-native", { merchantIdentifier: `merchant.${bundleId}`, enableGooglePay: false }],
  ],
  experiments: { typedRoutes: true },
  extra: { domain },
};

export default config;
