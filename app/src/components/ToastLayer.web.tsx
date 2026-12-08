// On the web, pages that sit over others live in their own top layer: the toast goes above all of them.
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { View } from "react-native";
export function ToastLayer({ children }: { children: ReactNode }) {
  const [el] = useState(() => (typeof document !== "undefined" ? document.createElement("div") : null));
  useEffect(() => {
    if (!el) return;
    el.style.cssText = "position:fixed;left:0;right:0;top:0;bottom:0;pointer-events:none;z-index:2147483000;display:flex";
    document.body.appendChild(el);
    return () => { el.remove(); };
  }, [el]);
  if (!el) return <>{children}</>;
  return createPortal(<View pointerEvents="box-none" style={{ flex: 1 }}>{children}</View>, el);
}
