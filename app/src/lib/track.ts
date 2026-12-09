// Rally's own usage analytics. Events queue here and go to our database in small batches.
// Nothing is sent to an outside analytics company. Never put message text, names or locations in props.
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { AppState, Platform } from "react-native";

type Ev = { name: string; screen?: string; props?: Record<string, unknown>; session: string; platform: string; version: string; at: string };
type Sender = (events: Ev[]) => Promise<unknown>;

const session = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const version = Constants.expoConfig?.version ?? "";
const KEY = "rally.track.v1";
let queue: Ev[] = [];
let screen = "";
let section = "";
let paused = false;
let send: Sender | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;

/** "/event/3f2a…" → "/event/:id", so screens group together and no ids are kept. */
export const tidyPath = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id").replace(/\/\d+(?=\/|$)/g, "/:n").slice(0, 80) || "/";

// the last few screens and errors, kept on the phone only, so a bug report can say what led up to it
let trail: string[] = [];
let lastErrors: string[] = [];

/** What a bug report carries without the person typing it: where they were, how they got there, the app version,
 *  the device, and any errors the app hit in the last few minutes (so the report lines up with the error log). */
export function bugContext() {
  const ua = Platform.OS === "web" && typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : Platform.OS;
  return { screen, trail, version, device: ua, session, errors: lastErrors };
}

export function track(name: string, props?: Record<string, unknown>) {
  if (name === "screen") trail = [...trail, screen].slice(-5);
  if (name === "error") lastErrors = [...lastErrors, String(props?.message ?? "").slice(0, 120)].slice(-3);
  if (paused && (name === "tap" || name === "field")) return;
  queue.push({ name, screen, props, session, platform: Platform.OS, version, at: new Date().toISOString() });
  if (queue.length > 200) queue = queue.slice(-200);
  if (queue.length >= 20) void flush();
  else if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, 8000);
}

export function trackScreen(path: string) {
  const s = tidyPath(path);
  if (s === screen) return;
  screen = s;
  section = "";
  track("screen");
}

/** A tab inside a screen (the post menu's task / event / pin / post), so its taps can be told apart. */
export function setTrackSection(s: string) {
  if (s === section) return;
  section = s;
  if (s) track("section", { section: s });
}
export const trackPlace = () => ({ screen, section });
/** While an admin has the analytics view on, their own taps aren't counted. */
export const pauseTaps = (on: boolean) => { paused = on; };

/** The name a tap or a text box is recorded under: the app's own words only. Anything with capitals, like someone's
 *  name, is "an item" (or "a field"), and those aren't shown anywhere. Shared with the analytics view. */
export function tapLabel(start: HTMLElement | null): { el: HTMLElement; label: string; kind: "tap" | "field" } | null {
  let el = start;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.getAttribute("contenteditable") === "true")) {
    // a text box goes by what it asks ("what do you need done?"), else its name
    const t = (el.getAttribute("placeholder") || el.getAttribute("aria-label") || "").split("·")[0].trim();
    const label = !t || t.length > 40 || /[A-Z]/.test(t.slice(1)) ? "a field" : t.toLowerCase();
    return { el, label, kind: "field" };
  }
  for (let i = 0; el && i < 6; i++, el = el.parentElement) {
    const role = el.getAttribute?.("role");
    const aria = el.getAttribute?.("aria-label");
    if (aria || (role && ["button", "link", "tab", "checkbox", "radio", "switch", "menuitem"].includes(role)) || el.tagName === "A" || el.tagName === "BUTTON") {
      let label = (aria ?? el.textContent ?? "").split(",")[0].trim();
      if (aria) label = /[A-Z]/.test(label.slice(1)) ? "an item" : label.toLowerCase();
      else if (!label || label.length > 32 || /[A-Z]/.test(label)) label = "an item";
      if (role === "tab" && label !== "an item") label = "tab: " + label;
      return { el, label: label.slice(0, 40), kind: "tap" };
    }
  }
  return null;
}

/** How this visit started: a notification, a link to something (an event someone sent), the app on the home screen,
 *  or a browser. Plus the page it opened on and the site that sent them, if any. */
function openedFrom(): Record<string, unknown> {
  if (Platform.OS !== "web" || typeof window === "undefined") return { source: "phone app" };
  try {
    const q = new URLSearchParams(window.location.search);
    const from = (q.get("from") ?? "").toLowerCase();
    const entry = tidyPath(window.location.pathname);
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    let site: string | null = null;
    try { const r = document.referrer ? new URL(document.referrer).hostname : ""; if (r && r !== window.location.hostname) site = r.replace(/^www\./, ""); } catch { /* no referrer */ }
    const tabs = ["/", "/social", "/campus", "/you"];
    const source = from === "push" || from === "notification" ? "a notification"
      : from === "email" ? "an email"
      : !tabs.includes(entry) ? "a link to something"
      : site ? "another site"
      : standalone ? "the home screen app" : "a browser";
    const ua = navigator.userAgent || "";
    const touchMac = /Macintosh/.test(ua) && (navigator as unknown as { maxTouchPoints?: number }).maxTouchPoints! > 1;
    const device = /iPhone/.test(ua) ? "iphone" : /iPad/.test(ua) || touchMac ? "ipad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "android phone" : "android tablet")
      : /Macintosh|Mac OS X/.test(ua) ? "mac" : /Windows/.test(ua) ? "windows" : /CrOS/.test(ua) ? "chromebook" : /Linux/.test(ua) ? "linux" : "other";
    return { source, entry, site, from: from || null, device, standalone: !!standalone };
  } catch { return { source: "unknown" }; }
}

export async function flush() {
  if (busy || !send || !queue.length) return;
  busy = true;
  const batch = queue.splice(0, 50);
  try { await send(batch); }
  catch { queue = [...batch, ...queue].slice(-200); }   // offline or signed out: keep them for later
  finally { busy = false; }
}

/** Called once at startup with the function that delivers a batch. */
export function startTracking(deliver: Sender) {
  if (send) return;
  send = deliver;
  AsyncStorage.getItem(KEY).then((v) => { if (v) { queue = [...(JSON.parse(v) as Ev[]), ...queue].slice(-200); AsyncStorage.removeItem(KEY).catch(() => {}); } }).catch(() => {});
  track("app_open", openedFrom());
  AppState.addEventListener("change", (s) => {
    if (s === "active") track("app_open", { resumed: true, source: "back to the open app" });
    else { track("app_close"); void flush().then(() => { if (queue.length) AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {}); }); }
  });
  const report = (e: unknown, fatal = false) => {
    const err = e as { message?: string; stack?: string };
    track("error", { message: String(err?.message ?? e).slice(0, 200), stack: String(err?.stack ?? "").slice(0, 600), fatal });
  };
  if (Platform.OS === "web" && typeof document !== "undefined") {
    // what people tap, so we can see what they do on a page and where they go next. only the app's own words for
    // buttons are kept (they're all lowercase); anything with capitals, like someone's name, is recorded as "an item"
    document.addEventListener("click", (ev) => {
      const hit = tapLabel(ev.target as HTMLElement | null);
      if (hit && hit.kind === "tap") track("tap", { label: hit.label, ...(section ? { section } : {}) });
    }, { capture: true, passive: true } as AddEventListenerOptions);
    document.addEventListener("focusin", (ev) => {
      const hit = tapLabel(ev.target as HTMLElement | null);
      if (hit && hit.kind === "field") track("field", { label: hit.label, ...(section ? { section } : {}) });
    }, { capture: true, passive: true } as AddEventListenerOptions);
  }
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.addEventListener("error", (ev) => report(ev.error ?? ev.message));
    window.addEventListener("unhandledrejection", (ev) => report(ev.reason));
    window.addEventListener("pagehide", () => { void flush(); });
  } else {
    const g = globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, f?: boolean) => void; setGlobalHandler: (h: (e: unknown, f?: boolean) => void) => void } };
    const prev = g.ErrorUtils?.getGlobalHandler();
    g.ErrorUtils?.setGlobalHandler((e, fatal) => { report(e, !!fatal); void flush(); prev?.(e, fatal); });
  }
}
