// Painting a photo's look into it needs a browser. Anywhere else it's drawn as it is.
import type { ReactNode } from "react";
import type { Fx } from "@/lib/vibes";
export const BAKES: Fx[] = [];
export function BakedPhoto({ children }: { path: string; src: string; look: { fx: Fx[]; by: number; light: string; dark: string; hot: string; paper: string; grain: string; dust: string }; raw?: boolean; children: ReactNode }) { return <>{children}</>; }
