// Open a page in Safari (or the phone's browser), never inside Rally.
// From the home-screen app, rallyu.app links count as "inside the app", so iOS would open them in place.
// On iPhone we hand the link to Safari directly with its x-safari scheme (iOS 17+); if the app is still
// on screen a moment later, Safari didn't take it, so we fall back to a new window.
import { Linking, Platform } from "react-native";

export const SITE = `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}`;

export function openOutside(pathOrUrl: string) {
  const url = /^https?:/i.test(pathOrUrl) ? pathOrUrl : SITE + pathOrUrl;
  if (Platform.OS !== "web") { Linking.openURL(url).catch(() => {}); return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const homeScreen = (navigator as any).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
  if (ios && homeScreen) {
    let left = false;
    const away = () => { if (document.visibilityState === "hidden") left = true; };
    document.addEventListener("visibilitychange", away);
    window.location.href = "x-safari-" + url;
    setTimeout(() => { document.removeEventListener("visibilitychange", away); if (!left) window.open(url, "_blank", "noopener"); }, 700);
    return;
  }
  window.open(url, "_blank", "noopener");
}
