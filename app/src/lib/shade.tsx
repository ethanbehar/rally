// On a computer the app is three depths of the same cream, like Discord's greys: the strip of pages is the deepest, the
// list beside it (chats, settings, the editor's tools) a step lighter, and what you're reading the lightest. Everything
// drawn inside a <Shade> takes its colours from that depth, so soft fills and lines still show on it.
import { type ReactNode } from "react";
import { PaintCtx, useColors, type Colors } from "./theme";
import { mix } from "./vibes";

export type Depth = "strip" | "panel";
const made = new Map<string, Colors>();
export function shaded(c: Colors, d: Depth): Colors {
  const key = `${c.bg}${d}`, had = made.get(key); if (had) return had;
  const dark = parseInt(c.bg.slice(1, 3), 16) < 100, to = dark ? "#000000" : "#9B7E5E", n = (x: number) => mix(c.bg, to, x), at = d === "strip" ? 0.17 : 0.075;
  const up = (x: number) => (dark ? mix(n(at), "#FFFFFF", x / 2) : n(at + x));
  const s: Colors = { ...c, bg: n(at), warm: n(at), soft: up(0.12), press: up(0.16), div: up(0.14), line: up(0.16), edge: up(0.14) };
  made.set(key, s); return s;
}
export function Shade({ depth, children }: { depth: Depth; children: ReactNode }) {
  const c = useColors();
  return <PaintCtx.Provider value={shaded(c, depth)}>{children}</PaintCtx.Provider>;
}
/** the same page on a phone keeps its own colours */
export const MaybeShade = ({ on, children }: { on: boolean; children: ReactNode }) => (on ? <Shade depth="panel">{children}</Shade> : <>{children}</>);
