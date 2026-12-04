// Open a page in the phone's browser, never inside Rally.
//  - the installed app: Linking hands it to the default browser, like any app.
//  - the home-screen web app on iPhone: iOS only ever shows links in a Safari sheet on top of the app, and gives
//    web apps no way to reach the default browser. The x-safari scheme (iOS 17+) is the one way to open real
//    Safari, so we use it; if the app is still on screen a moment later, it didn't work, and we fall back.
//  - elsewhere from the home screen: rallyu.app links count as "inside the app", so they go through
//    www.rallyu.app (which redirects to the same page) and the phone hands them to the browser.
import { Linking, Platform } from "react-native";

const DOMAIN = process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app";
export const SITE = `https://${DOMAIN}`;

export function openOutside(pathOrUrl: string) {
  const url = /^https?:/i.test(pathOrUrl) ? pathOrUrl : SITE + pathOrUrl;
  if (Platform.OS !== "web") { Linking.openURL(url).catch(() => {}); return; }
  const homeScreen = (navigator as any).standalone === true || !!window.matchMedia?.("(display-mode: standalone)").matches;
  if (!homeScreen) { window.open(url, "_blank", "noopener"); return; }
  const out = DOMAIN.startsWith("www.") ? url : url.replace(`://${DOMAIN}`, `://www.${DOMAIN}`);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios) { window.open(out, "_blank", "noopener"); return; }
  let left = false;
  const away = () => { if (document.visibilityState === "hidden") left = true; };
  document.addEventListener("visibilitychange", away);
  window.location.href = "x-safari-" + url;
  setTimeout(() => { document.removeEventListener("visibilitychange", away); if (!left) window.open(out, "_blank", "noopener"); }, 800);
}
