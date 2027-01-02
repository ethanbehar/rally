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
    let raf = 0, grace = 0;
    const read = () => {
      // the keyboard is only "up" while something you type in has the cursor. the sizes alone can't be trusted: in the
      // home-screen app iOS sometimes keeps reporting a short screen after the keyboard has gone (or on a page it
      // never opened on), and the page then sat in a box pushed down from the top and cut off at the bottom
      // (housing, Dec 20). with nothing focused, the page always fills the screen
      const a = document.activeElement as HTMLElement | null;
      const typing = !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
      const open = typing && window.innerHeight - v.height > 120;
      if (!open) {
        // the cursor can leave the box for a blink while the keyboard is on its way up (the haptic tick's hidden
        // switch takes it, a tap lands between two boxes). letting go at once dropped the sheet back down for a
        // frame and then up again (Dec 22 recording). so with the screen still short, wait a beat and look again
        const short = window.innerHeight - v.height > 120, now = Date.now();
        if (short && !grace) { grace = now + 220; setTimeout(read, 240); return; }
        if (short && now < grace) return;
        grace = 0;
        setSeen((s) => (s ? null : s)); if (window.scrollY && !document.documentElement.classList.contains("site")) window.scrollTo(0, 0); return;
      }
      grace = 0;
      const top = Math.max(0, Math.round(v.offsetTop)), height = Math.round(v.height);
      setSeen((s) => (s && s.top === top && s.height === height ? s : { top, height }));
    };
    // follow the keyboard as it moves, in the same frame (waiting a frame is what showed a strip of blank page at
    // the top while it slid), and once more on the next frame for the position iOS settles on
    const on = () => { read(); cancelAnimationFrame(raf); raf = requestAnimationFrame(read); };
    // focusing the box: iOS scrolls the page a moment later, sometimes twice (once more to show the caret when
    // there's text in it), so look again as it does
    const focus = () => { for (const t of [60, 180, 360, 600]) setTimeout(read, t); };
    v.addEventListener("resize", on); v.addEventListener("scroll", on); window.addEventListener("focusin", focus); window.addEventListener("focusout", focus);
    on();
    return () => { cancelAnimationFrame(raf); v.removeEventListener("resize", on); v.removeEventListener("scroll", on); window.removeEventListener("focusin", focus); window.removeEventListener("focusout", focus); };
  }, []);
  return seen;
}

/** With the keyboard up, bring the field being typed in to the top of whatever scrolls around it (a popup's body), so
 *  it is never left half under the popup's top edge or behind the keys. Moves only that scroller, never the page. */
export function revealFocused() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const a = document.activeElement as HTMLElement | null;
  if (!a || !(a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable)) return;
  let box: HTMLElement | null = a.parentElement;
  while (box && box !== document.body) {
    const o = getComputedStyle(box).overflowY;
    if ((o === "auto" || o === "scroll") && box.scrollHeight > box.clientHeight + 4) break;
    box = box.parentElement;
  }
  if (!box || box === document.body) return;
  const top = a.getBoundingClientRect().top - box.getBoundingClientRect().top;
  box.scrollTo({ top: Math.max(0, box.scrollTop + top - 28), behavior: "smooth" });
}
