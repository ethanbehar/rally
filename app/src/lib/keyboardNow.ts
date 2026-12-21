import { Platform } from "react-native";

/** Call inside a tap that is about to open a search box or any other field that appears a moment later. iPhones only
 *  raise the keyboard for a focus made during the tap itself, so this focuses an unseen field straight away; when the
 *  real field focuses a beat later the keyboard is already up and simply moves over to it. Does nothing off the web. */
export function keyboardNow() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const i = document.createElement("input");
  i.setAttribute("aria-hidden", "true");
  i.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0";
  document.body.appendChild(i);
  i.focus({ preventScroll: true });
  setTimeout(() => i.remove(), 1200);
}
