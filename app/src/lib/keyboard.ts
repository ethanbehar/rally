// On a phone's web app, iOS slides the whole page up when the keyboard opens, pushing the top of the screen away
// and leaving a gap above the keyboard. This tracks the part of the screen you can actually see, so a page can sit
// exactly in it: header at the top, message box right on the keyboard, like Discord.
import { useEffect, useState } from "react";
import { Platform } from "react-native";

export type Seen = { top: number; height: number } | null;

export function useVisibleArea(): Seen {
  const [seen, setSeen] = useState<Seen>(null);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || !window.visualViewport) return;
    const v = window.visualViewport;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const open = window.innerHeight - v.height > 120;
        if (!open) { setSeen(null); if (window.scrollY) window.scrollTo(0, 0); return; }
        setSeen({ top: Math.max(0, v.offsetTop), height: v.height });
      });
    };
    v.addEventListener("resize", on); v.addEventListener("scroll", on);
    on();
    return () => { cancelAnimationFrame(raf); v.removeEventListener("resize", on); v.removeEventListener("scroll", on); };
  }, []);
  return seen;
}
