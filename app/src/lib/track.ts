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
let send: Sender | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;

/** "/event/3f2a…" → "/event/:id", so screens group together and no ids are kept. */
export const tidyPath = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id").replace(/\/\d+(?=\/|$)/g, "/:n").slice(0, 80) || "/";

export function track(name: string, props?: Record<string, unknown>) {
  queue.push({ name, screen, props, session, platform: Platform.OS, version, at: new Date().toISOString() });
  if (queue.length > 200) queue = queue.slice(-200);
  if (queue.length >= 20) void flush();
  else if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, 8000);
}

export function trackScreen(path: string) {
  const s = tidyPath(path);
  if (s === screen) return;
  screen = s;
  track("screen");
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
  track("app_open");
  AppState.addEventListener("change", (s) => {
    if (s === "active") track("app_open", { resumed: true });
    else { track("app_close"); void flush().then(() => { if (queue.length) AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {}); }); }
  });
  const report = (e: unknown, fatal = false) => {
    const err = e as { message?: string; stack?: string };
    track("error", { message: String(err?.message ?? e).slice(0, 200), stack: String(err?.stack ?? "").slice(0, 600), fatal });
  };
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
