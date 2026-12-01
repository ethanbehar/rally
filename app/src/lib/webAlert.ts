// React Native's Alert does nothing in a browser, so every "are you sure?" in the app was silently skipped
// on the web build. This draws the same question as a small card with the app's own buttons.
import { Alert, Platform } from "react-native";

type Btn = { text?: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void };

export function installWebAlert() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  (Alert as any).alert = (title: string, message?: string, buttons?: Btn[]) => {
    const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const col = dark ? { bg: "#30271f", ink: "#F3EBE3", muted: "#A8968A", soft: "#3d3229", danger: "#EDA3AA" } : { bg: "#fffdf6", ink: "#4E4440", muted: "#6E5A50", soft: "#f1e6d8", danger: "#B4434E" };
    const css = (el: HTMLElement, st: Partial<CSSStyleDeclaration>) => { Object.assign(el.style, st); return el; };
    const scrim = css(document.createElement("div"), { position: "fixed", inset: "0", zIndex: "10000", background: "rgba(40,20,10,0.4)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", opacity: "0", transition: "opacity .18s ease" });
    const card = css(document.createElement("div"), { width: "100%", maxWidth: "320px", background: col.bg, borderRadius: "22px", padding: "20px 16px 14px", boxShadow: "0 18px 50px rgba(40,20,10,0.3)", transform: "scale(.94)", transition: "transform .18s ease" });
    card.setAttribute("role", "alertdialog");
    const h = css(document.createElement("div"), { fontFamily: "Outfit_700Bold, system-ui, sans-serif", fontSize: "19px", color: col.ink, textAlign: "center", letterSpacing: "-0.3px" });
    h.textContent = title;
    card.append(h);
    if (message) { const m = css(document.createElement("div"), { fontFamily: "Figtree_500Medium, system-ui, sans-serif", fontSize: "14px", lineHeight: "19px", color: col.muted, textAlign: "center", marginTop: "6px" }); m.textContent = message; card.append(m); }
    const row = css(document.createElement("div"), { display: "flex", gap: "8px", marginTop: "16px" });
    const close = () => { scrim.style.opacity = "0"; setTimeout(() => scrim.remove(), 200); };
    const list: Btn[] = buttons?.length ? buttons : [{ text: "ok" }];
    for (const b of list) {
      const solid = b.style !== "cancel";
      const el = css(document.createElement("button"), { flex: "1", height: "44px", border: "0", borderRadius: "13px", cursor: "pointer", fontFamily: "Figtree_700Bold, system-ui, sans-serif", fontSize: "14.5px", background: b.style === "destructive" ? col.danger : solid ? col.ink : col.soft, color: solid ? col.bg : col.ink });
      el.textContent = (b.text ?? "ok").toLowerCase();
      el.onclick = () => { close(); b.onPress?.(); };
      row.append(el);
    }
    card.append(row);
    scrim.append(card);
    scrim.onclick = (e) => { if (e.target === scrim) { close(); list.find((b) => b.style === "cancel")?.onPress?.(); } };
    document.body.append(scrim);
    requestAnimationFrame(() => { scrim.style.opacity = "1"; card.style.transform = "none"; });
  };
}
