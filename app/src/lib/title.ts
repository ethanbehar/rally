// What the browser's tab says. The newest page that names itself wins; when it closes, the one under it is back. A page
// that doesn't name itself goes by its address (src/lib/title.ts NAMES), and anything else is just "rally".
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

const NAMES: Record<string, string> = { "/": "rally", "/social": "social", "/campus": "campus", "/you": "you", "/map": "map", "/notifications": "notifications", "/settings": "settings", "/admin": "admin", "/compose": "new post", "/account": "edit profile", "/friends": "friends", "/calendar": "calendar", "/search": "search" };
const open: { t: string }[] = [];
let base = "rally", later: ReturnType<typeof setTimeout>[] = [];
const show = () => { if (Platform.OS === "web" && typeof document !== "undefined") { const t = open[open.length - 1]?.t; document.title = t ? `${t} · rally` : base; } };
export function useTitle(t?: string | null) {
  const me = useRef({ t: "" }).current;
  useEffect(() => { if (!t) return; me.t = t; if (!open.includes(me)) open.push(me); show(); return () => { const i = open.indexOf(me); if (i >= 0) open.splice(i, 1); show(); }; }, [t, me]);
}
/** called once, by the app's outer layout, as you move around */
export function titleFor(path: string) { const n = NAMES[path]; base = !n || n === "rally" ? "rally" : `${n} · rally`; show(); for (const t of later) clearTimeout(t); later = [300, 1200, 3000].map((ms) => setTimeout(show, ms)); }
// said again once the page has settled: a popup on its way out, or the browser filling in the page's own title, could have the last word
