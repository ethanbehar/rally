// The website's paper and movement are web-only; these keep imports working in the phone builds.
import type { ReactNode } from "react";
export const Torn = (_: { fill?: string }) => null;
export const Rise = ({ children }: { children: string; from?: number }) => <>{children}</>;
export const Print = (_: { src: string; w: number; h: number; cap?: string; tape?: "a" | "b" }) => null;
export const Flyer = (_: { name: string; tape?: "a" | "b" }) => null;
export const Ticket = (_: { title: string; children: ReactNode; no: string }) => null;
export const Tag = (_: { children: ReactNode; now?: boolean; live?: boolean }) => null;
