// Pages drawn inside a swipe preview: as you pull the next page in from the side, the real page is drawn under your
// finger (not a sketch of it), so letting go doesn't swap one picture for another. A page in a preview gets its route
// params from here and draws itself without its own pop-over frame or slide-in.
import { createContext, useContext } from "react";

export const PeekCtx = createContext<{ params?: Record<string, string>; /** not a preview: the real page, living beside the list on a computer */ docked?: boolean } | null>(null);
export const usePeek = () => useContext(PeekCtx);

// a swipe just opened the page it was previewing: that page is already on screen, so it doesn't slide in again
let swipedOpenAt = 0;
export const markSwipeOpen = () => { swipedOpenAt = Date.now(); };
export const justSwipedOpen = () => Date.now() - swipedOpenAt < 900;
