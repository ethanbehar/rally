// The left bar settings and admin share on a computer. Going from one to the other keeps the bar where it is and only
// changes what's beside it, so it's one place, not a menu that opens another menu.
import { router } from "expo-router";
import type { IconName } from "@/components/Icon";
import type { MenuItem } from "@/components/SideMenu";
import { markSwipeOpen } from "@/lib/peek";

/** admin's five pages: key, name, icon, and the panel each opens on (for an admin, and for a campus mod) */
const ADMIN: [string, string, IconName, string, string][] = [["todo", "inbox", "bell", "todo", "todo"], ["fill", "pages", "plus", "import", "import"], ["see", "home", "image", "look", "look"], ["people", "people", "people", "join", "people"], ["numbers", "stats", "chart", "usage", "usage"]];
/** how many are waiting on each, as of the last time admin was open */
export const hubWaits: Record<string, number> = {};
/** swaps the page under the bar without it sliding in again */
const swap = (to: string) => { markSwipeOpen(); router.replace(to as never); };

export function settingsGroups({ role, code, asMod, here }: { role: string | null | undefined; /** the second step isn't done yet, so admin is one button that asks for it */ code?: boolean; /** an admin looking at what a mod sees */ asMod?: boolean; /** opens one of settings' own pages, when settings is what's showing */ here?: (key: string) => void }): { label?: string; items: MenuItem[] }[] {
  const go = (key: string) => () => (here ? here(key) : swap(`/settings?open=${key}`));
  const mod = role === "mod" || asMod;
  const team: MenuItem[] = !role ? [] : code ? [{ key: "admin", label: role === "admin" ? "admin" : "campus mod", icon: "shield", onPress: () => swap("/admin") }]
    : [...ADMIN.map(([k, label, icon, full, less]) => ({ key: `h:${k}`, label, icon, n: hubWaits[k], onPress: () => swap(`/admin?tab=${mod ? less : full}${asMod ? "&as=mod" : ""}`) })),
      ...(role === "admin" ? [{ key: "mod", label: asMod ? "back to admin" : "see what mods see", icon: "eye" as const, onPress: () => swap(asMod ? "/admin?tab=todo" : "/admin?tab=todo&as=mod") }] : [])];
  return [
    { label: "settings", items: [{ key: "notif", label: "notifications", icon: "bell", onPress: go("notif") }, { key: "privacy", label: "privacy", icon: "eye", onPress: go("privacy") }, { key: "look", label: "appearance", icon: "smile", onPress: go("look") }] },
    { label: "yours", items: [{ key: "book", label: "creator page", icon: "cal", onPress: go("book") }, { key: "money", label: "money", icon: "dollar", onPress: go("money") }, { key: "history", label: "history", icon: "clock", onPress: go("history") }] },
    ...(team.length ? [{ label: mod ? "campus mod" : "admin", items: team }] : []),
    { label: "rally", items: [{ key: "invite", label: "invite friends", icon: "send", onPress: go("invite") }, { key: "bug", label: "send feedback", icon: "flag", onPress: go("bug") }] },
    { items: [{ key: "out", label: "sign out", icon: "signout", onPress: go("out") }, { key: "delete", label: "delete account", icon: "trash", danger: true, onPress: go("delete") }] },
  ];
}
