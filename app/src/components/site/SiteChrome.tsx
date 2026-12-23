// The web-only site frame has no phone version; these keep imports working outside the web build.
import type { ReactNode } from "react";
export const COMPANY = "Sidetask LLC";
export const ADDRESS = ["595 New Loudon Rd", "Box 114", "Latham, NY 12110"];
export const CONTACT = "hello@rallyu.app";
export const Go = ({ children }: { to: string; className?: string; children: ReactNode; label?: string }) => <>{children}</>;
export const Nav = () => null;
export const Footer = () => null;
export type Tone = "kraft" | "ox" | "denim" | "wheat" | "ink";
export type Pin = { at: object; r: number; dx: number; dy: number; dr: number; d?: number; body: ReactNode };
export const SiteShell = ({ children }: { children?: ReactNode; head?: ReactNode; tone?: Tone; pins?: Pin[]; bare?: boolean }) => <>{children}</>;
