// Open a page in the phone's browser (whatever the person uses by default), never inside Rally.
// In the installed app that's what Linking does. In the home-screen web app, rallyu.app links count as
// "inside the app", so we send them through www.rallyu.app (it redirects to the same page): to the phone
// that's another site, so it hands the link to the browser instead of opening it in place.
import { Linking, Platform } from "react-native";

const DOMAIN = process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app";
export const SITE = `https://${DOMAIN}`;

export function openOutside(pathOrUrl: string) {
  const url = /^https?:/i.test(pathOrUrl) ? pathOrUrl : SITE + pathOrUrl;
  if (Platform.OS !== "web") { Linking.openURL(url).catch(() => {}); return; }
  const homeScreen = (navigator as any).standalone === true || !!window.matchMedia?.("(display-mode: standalone)").matches;
  const out = homeScreen && !DOMAIN.startsWith("www.") ? url.replace(`://${DOMAIN}`, `://www.${DOMAIN}`) : url;
  window.open(out, "_blank", "noopener");
}
