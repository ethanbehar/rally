// A star on anything in the club dashboard: every officer sees it, and what's starred is gathered on the today page.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Pressable } from "react-native";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type S = { list: ws.WsStar[]; has: (k: ws.WsStarKind, id: string) => boolean; flip: (k: ws.WsStarKind, id: string, title: string) => void };
const Ctx = createContext<S | null>(null);
export const useStars = () => useContext(Ctx);
export function StarHost({ o, children }: { o: string; children: ReactNode }) {
  const qc = useQueryClient(), toast = useToast(), key = ["wsStars", o], q = useQuery({ queryKey: key, queryFn: () => ws.wsStars(o), enabled: o !== "all", staleTime: 30_000 });
  const v = useMemo<S>(() => { const list = q.data ?? [], has = (k: ws.WsStarKind, id: string) => list.some((s) => s.kind === k && s.id === id); return { list, has,
    flip: (k, id, title) => { const on = !has(k, id), was = list; qc.setQueryData(key, on ? [{ kind: k, id, title, sub: "" }, ...list] : list.filter((s) => !(s.kind === k && s.id === id))); ws.wsStar(o, k, id, on).then(() => qc.invalidateQueries({ queryKey: key }), (e) => { qc.setQueryData(key, was); toast(friendlyError(e)); }); } }; }, [q.data, o]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export function Star({ kind, id, title, size = 30 }: { kind: ws.WsStarKind; id: string; title: string; size?: number }) {
  const s = useContext(Ctx), c = useColors(); if (!s) return null; const on = s.has(kind, id);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `Take the star off ${title}` : `Star ${title}`} hitSlop={6} {...({ dataSet: { nodrag: "1" } } as object)} onPress={(e) => { e.stopPropagation?.(); s.flip(kind, id, title); }}
      style={(st) => ({ width: size, height: size, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.wheatSoft : st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent" })}><Icon name="star" size={15} color={on ? c.tanInk : c.muted} stroke={on ? 2.5 : 2} /></Pressable>);
}
