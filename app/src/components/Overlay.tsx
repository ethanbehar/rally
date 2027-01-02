// A full-screen page that sits over the one it came from (a chat, a board). On the web it lives in its own layer
// at the top of the page, so nothing around it can shift it: it fills the whole screen, and with the keyboard up
// it fits exactly the part you can see (header at the top, message box right on the keyboard), like Discord.
// On a computer it leaves the strip of pages on the left showing, so you can always get to them.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Modal, Platform, Pressable, View } from "react-native";
import { useVisibleArea } from "@/lib/keyboard";
import { useColors } from "@/lib/theme";
import { RAIL_W, useRailUp, useWide } from "@/lib/wide";

export function Overlay({ children, onClose, full, still }: { /** the keyboard comes up over this page instead of squeezing it: what's along the bottom stays there, behind it */ still?: boolean; /** covers the strip of pages too: an editor. "pop": a big popup in the middle with the app dimmed behind it (settings, admin, a club's dashboard) */ full?: boolean | "pop"; children: ReactNode; onClose: () => void }) {
  const seen = useVisibleArea();
  const c = useColors();
  const wideNow = useWide();
  const rail = useRailUp();
  if (Platform.OS !== "web") return <View style={{ flex: 1 }}>{children}</View>;
  // the same layer with or without the strip: swapping layers as it came up redrew the page halfway through arriving
  if (wideNow) return <Beside left={rail && !full ? RAIL_W : 0} cover={!!full} pop={full === "pop"} onClose={onClose}>{children}</Beside>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      {/* with the keyboard up, anything the page doesn't cover (while the keyboard is still settling, or the bar iOS
          puts on top of it) shows this page's own background, never the page underneath */}
      {seen ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.bg }} /> : null}
      <View style={seen ? { position: "absolute", left: 0, right: 0, top: seen.top, height: still ? window.innerHeight : seen.height } : { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>{children}</View>
    </Modal>
  );
}

// pages open right now, newest last: escape closes only the top one (a popup over it takes the key first)
const stack: { cover: boolean }[] = [];
function Beside({ children, onClose, left, cover, pop }: { left: number; cover: boolean; pop: boolean; children: ReactNode; onClose: () => void }) {
  const me = useRef({ cover }).current, close = useRef(onClose), c = useColors(); close.current = onClose;
  // opened from something that covers the strip of pages: this covers it too, or the strip would come back over a popup
  const [over] = useState(() => stack.some((x) => x.cover));
  useEffect(() => {
    me.cover = cover || over; stack.push(me);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "Escape" || e.defaultPrevented || stack[stack.length - 1] !== me || /INPUT|TEXTAREA/.test(t?.tagName ?? "") || document.querySelector("[aria-modal=true]")) return;
      close.current();
    };
    window.addEventListener("keydown", key);
    return () => { stack.splice(stack.indexOf(me), 1); window.removeEventListener("keydown", key); };
  }, [me]);   // eslint-disable-line react-hooks/exhaustive-deps
  // one under 9999: a popup that belongs to this page (made before it was put on the screen) always lands on top of it
  const layer = { position: "fixed", top: 0, right: 0, bottom: 0, left: over ? 0 : left, zIndex: 9998, overflow: "hidden" } as object;
  if (pop) return createPortal(
    <View {...({ dataSet: { popin: "1" } } as object)} style={[layer, { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(30,20,15,0.5)" }]}>
      <Pressable accessibilityLabel="Close" onPress={() => close.current()} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" } as object} />
      <View {...({ dataSet: { popbox: "1" } } as object)} style={{ width: "calc(100vw - 96px)", maxWidth: 1240, height: "calc(100vh - 72px)", maxHeight: 980, borderRadius: 18, overflow: "hidden", backgroundColor: c.bg, boxShadow: "0 24px 80px rgba(20,12,8,0.35)" } as object}>{children}</View>
    </View>, document.body);
  return createPortal(<View style={layer}>{children}</View>, document.body);
}
