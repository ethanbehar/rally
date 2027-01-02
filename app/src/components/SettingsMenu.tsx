// The left bars of settings and of admin on a computer. Two places (Jan 2): settings is yours, admin is the shield's.
import { router } from "expo-router";
import type { IconName } from "@/components/Icon";
import type { MenuItem } from "@/components/SideMenu";
import { host } from "@/lib/settingsHost";
import { markSwipeOpen } from "@/lib/peek";

/** admin's pages: key, name, icon, and the panel each opens on (for an admin, and for a campus mod) */
const ADMIN: [string, string, IconName, string, string][] = [["todo", "inbox", "bell", "todo", "todo"], ["fill", "pages", "plus", "import", "import"], ["see", "home", "image", "look", "look"], ["people", "people", "people", "join", "people"], ["campus", "schools", "cap", "tools", "tools"], ["numbers", "stats", "chart", "usage", "usage"]];
/** how many are waiting on each, as of the last time admin was open */
export const hubWaits: Record<string, number> = {};
/** swaps the page under the bar without it sliding in again */
const swap = (to: string) => { if (host.go) { const q = new URLSearchParams(to.split("?")[1] ?? ""); host.go({ open: q.get("open") ?? undefined, tab: q.get("tab") ?? undefined, as: q.get("as") ?? undefined }); return; }
  // already in there: only what it shows changes. going to it again opened the whole popup a second time
  const [path, rest] = to.split("?"); if (typeof window !== "undefined" && window.location?.pathname === path) { const q = new URLSearchParams(rest ?? ""); router.setParams({ tab: q.get("tab") ?? "", as: q.get("as") ?? "", open: q.get("open") ?? "" } as never); return; }
  markSwipeOpen(); router.replace(to as never); };

/** settings' own list. admin isn't in it: that's a dashboard of its own, behind the shield */
export function settingsGroups({ here, outside }: { /** a page of the website, in its own tab */ outside: (to: string) => void; /** opens one of settings' own pages, when settings is what's showing */ here?: (key: string) => void }): { label?: string; items: MenuItem[] }[] {
  const go = (key: string) => () => (here ? here(key) : swap(`/settings?open=${key}`));
  return [
    { label: "you", items: [{ key: "profile", label: "profile", icon: "person", onPress: go("profile") }, { key: "account", label: "account", icon: "lock", onPress: go("account") }, { key: "creator", label: "creator page", icon: "cal", out: true, onPress: () => router.push("/creator" as never) }, { key: "money", label: "money", icon: "dollar", onPress: go("money") }, { key: "history", label: "history", icon: "clock", onPress: go("history") }] },
    { label: "settings", items: [{ key: "notif", label: "notifications", icon: "bell", onPress: go("notif") }, { key: "privacy", label: "privacy", icon: "eye", onPress: go("privacy") }] },
    { label: "rally", items: [{ key: "invite", label: "invite friends", icon: "send", onPress: go("invite") }, { key: "bug", label: "send feedback", icon: "flag", onPress: go("bug") }, { key: "support", label: "support", icon: "ask", out: true, onPress: () => outside("/support") }, { key: "pp", label: "privacy policy", icon: "shield", out: true, onPress: () => outside("/privacy") }, { key: "terms", label: "terms", icon: "list", out: true, onPress: () => outside("/terms") }, { key: "out", label: "sign out", icon: "signout", onPress: go("out") }] },
  ];
}
export function adminGroups({ role, asMod }: { role: string; /** an admin looking at what a mod sees */ asMod?: boolean }): { items: MenuItem[] }[] {
  const mod = role === "mod" || asMod;
  return [{ items: ADMIN.map(([k, label, icon, full, less]) => ({ key: `h:${k}`, label, icon, n: hubWaits[k], onPress: () => swap(`/admin?tab=${mod ? less : full}${asMod ? "&as=mod" : ""}`) })) }];
}
/** an admin, or what a campus mod would see */
export const seeAs = (as: "admin" | "mod") => swap(as === "mod" ? "/admin?tab=todo&as=mod" : "/admin?tab=todo");
