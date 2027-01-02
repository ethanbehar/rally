// A full-screen page that sits over the one it came from (a chat, a board). On the web it lives in its own layer
// at the top of the page, so nothing around it can shift it: it fills the whole screen, and with the keyboard up
// it fits exactly the part you can see (header at the top, message box right on the keyboard), like Discord.
// On a computer it leaves the strip of pages on the left showing, so you can always get to them.
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Modal, Platform, View } from "react-native";
import { useVisibleArea } from "@/lib/keyboard";
import { useColors } from "@/lib/theme";
import { RAIL_W, useRailUp, useWide } from "@/lib/wide";

export function Overlay({ children, onClose, full }: { /** covers the strip of pages too: settings, admin, a club's dashboard */ full?: boolean; children: ReactNode; onClose: () => void }) {
  const seen = useVisibleArea();
  const c = useColors();
  const wideNow = useWide();
  const rail = useRailUp();
  if (Platform.OS !== "web") return <View style={{ flex: 1 }}>{children}</View>;
  // the same layer with or without the strip: swapping layers as it came up redrew the page halfway through arriving
  if (wideNow) return <Beside left={rail && !full ? RAIL_W : 0} onClose={onClose}>{children}</Beside>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      {/* with the keyboard up, anything the page doesn't cover (while the keyboard is still settling, or the bar iOS
          puts on top of it) shows this page's own background, never the page underneath */}
      {seen ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.bg }} /> : null}
      <View style={seen ? { position: "absolute", left: 0, right: 0, top: seen.top, height: seen.height } : { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>{children}</View>
    </Modal>
  );
}

// pages open right now, newest last: escape closes only the top one (a popup over it takes the key first)
const stack: object[] = [];
function Beside({ children, onClose, left }: { left: number; children: ReactNode; onClose: () => void }) {
  const me = useRef({}).current, close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    stack.push(me);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "Escape" || e.defaultPrevented || stack[stack.length - 1] !== me || /INPUT|TEXTAREA/.test(t?.tagName ?? "") || document.querySelector("[aria-modal=true]")) return;
      close.current();
    };
    window.addEventListener("keydown", key);
    return () => { stack.splice(stack.indexOf(me), 1); window.removeEventListener("keydown", key); };
  }, [me]);
  return createPortal(<View style={{ position: "fixed", top: 0, right: 0, bottom: 0, left, zIndex: 9999, overflow: "hidden" } as object}>{children}</View>, document.body);
}
