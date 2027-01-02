// A computer's layout for a page with sections (admin, settings): the menu stays on the left, what you picked is beside
// it, the way Discord's settings work. On a phone the same pages are a list you tap into.
import { Shade, shaded } from "@/lib/shade";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { scrollBox } from "@/lib/scrollDom";
import { useSpot } from "@/lib/settingsHost";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { CloseEsc, Sheet, T } from "@/components/ui";
import { fx, rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export type MenuItem = { key: string; label: string; icon?: IconName; n?: number; /** leads somewhere else */ out?: boolean; danger?: boolean; onPress: () => void; /** its parts, listed under it while it's open */ subs?: { key: string; label: string; n?: number; on: boolean; onPress: () => void }[] };
/** one part of a section: they sit one under another */
export type Part = { key: string; label: string; n?: number; right?: ReactNode; sub?: string; body: () => ReactNode };
/** how far down the list at the left is, kept between settings and admin so it never jumps */
let sideY = 0;
/** Draws itself once it's nearly in view, so a long page doesn't load everything at once. */
function Near({ id, first, children }: { id: string; first: boolean; children: () => ReactNode }) {
  const [up, setUp] = useState(first), ref = useRef<unknown>(null);
  useEffect(() => { if (up) return; const el = ref.current as unknown as Element | null; if (!el || typeof IntersectionObserver === "undefined") { setUp(true); return; }
    const o = new IntersectionObserver((x) => { if (x.some((e) => e.isIntersecting)) setUp(true); }, { rootMargin: "500px 0px" }); o.observe(el); return () => o.disconnect(); }, [up]);
  return <View ref={ref as never} {...({ dataSet: { part: id } } as object)} style={{ gap: 12, minHeight: up ? undefined : 320 }}>{up ? children() : null}</View>;
}
export function SideMenu({ groups, on, children, parts, at, one, head, foot, max = 900 }: { /** each part is a page of its own, rather than all of them one under another */ one?: boolean; /** what's in the open section, in order */ parts?: Part[]; /** the part to open on */ at?: string; groups: { label?: string; items: MenuItem[] }[]; on: string | null; children?: ReactNode; /** over the list: whose settings these are */ head?: ReactNode; foot?: ReactNode; max?: number }) {
  const c = shaded(useColors(), "panel"), side = useRef<unknown>(null), main = useRef<unknown>(null), shown = useSpot().on;
  const list = parts ?? [], ids = list.map((x) => x.key).join("|"), [seen, setSeen] = useState(at ?? list[0]?.key), hold = useRef<(() => void) | null>(null);
  // the two lists that scroll, found from something inside them
  const nodeOf = (r: unknown) => { let e = (r as HTMLElement | null)?.parentElement ?? null; while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; return e; }, box = () => (typeof document === "undefined" ? null : nodeOf(main.current));
  useEffect(() => { const el = nodeOf(side.current); if (shown && el) el.scrollTop = sideY; }, [shown]);
  // go to a part, and stay on it while the ones above are still filling in, until you scroll yourself
  const jump = (key: string, smooth?: boolean) => {
    hold.current?.(); setSeen(key); const el = box(); if (!el) return; if (one) { el.scrollTop = 0; return; }
    const spot = () => el.querySelector<HTMLElement>(`[data-part="${key}"]`), put = (b: "smooth" | "auto") => { const p = spot(); if (p) scrollBox(el, el.scrollTop + p.getBoundingClientRect().top - el.getBoundingClientRect().top - 20, b === "smooth"); };
    put(smooth ? "smooth" : "auto");
    let on = true; const t0 = Date.now(), ro = new ResizeObserver(() => { if (on && Date.now() - t0 > (smooth ? 450 : 0)) put("auto"); }); el.querySelectorAll("[data-part]").forEach((x) => ro.observe(x));
    const stop = () => { if (!on) return; on = false; ro.disconnect(); clearTimeout(t); el.removeEventListener("wheel", stop); el.removeEventListener("pointerdown", stop); el.removeEventListener("keydown", stop); hold.current = null; }, t = setTimeout(stop, 2500);
    el.addEventListener("wheel", stop, { passive: true }); el.addEventListener("pointerdown", stop); el.addEventListener("keydown", stop); hold.current = stop;
  };
  useEffect(() => { if (!shown) return; const key = at && list.some((x) => x.key === at) ? at : list[0]?.key; if (!key) return; setSeen(key); const t = setTimeout(() => { if (key === list[0]?.key) { hold.current?.(); const el = box(); if (el) el.scrollTop = 0; } else jump(key); }, 0); return () => clearTimeout(t); }, [on, at, ids, shown]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => hold.current?.(), []);
  const follow = () => {
    if (one || hold.current || list.length < 2) return; const el = box(); if (!el) return; const top = el.getBoundingClientRect().top, all = Array.from(el.querySelectorAll<HTMLElement>("[data-part]"));
    const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 4, now = end ? all[all.length - 1] : [...all].reverse().find((x) => x.getBoundingClientRect().top <= top + el.clientHeight * 0.3) ?? all[0];
    if (now && now.dataset.part !== seen) setSeen(now.dataset.part!);
  };
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <Shade depth="panel"><View style={{ flexGrow: 0, flexShrink: 0, width: 264, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.div }}>
        <ScrollView onScroll={(e) => { if (shown) sideY = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={50} showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 22, paddingBottom: 30 }}>
          <View ref={side as never} />
          {head ? <View style={{ paddingBottom: 16 }}>{head}</View> : null}
          {groups.map((g, i) => (
            <View key={g.label ?? i} style={{ gap: 2, paddingTop: i ? 10 : 0, marginTop: i ? 10 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              {g.label ? <T size={13} weight="bold" color={c.muted2} style={{ paddingHorizontal: 12, paddingBottom: 4 }}>{g.label}</T> : null}
              {g.items.map((m) => {
                const sel = on === m.key, subs = sel && list.length ? list.map((x) => ({ key: x.key, label: x.label, n: x.n, on: x.key === seen, onPress: () => jump(x.key, true) })) : m.subs;
                return (<View key={m.key}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={m.onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, height: 36, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: sel ? c.edge : st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
                    {m.icon ? <Icon name={m.icon} size={18} color={m.danger ? c.danger : sel ? c.ink : c.muted2} /> : null}
                    <T size={15} weight={sel ? "bold" : "semi"} asis lines={1} color={m.danger ? c.danger : c.ink} style={{ flex: 1 }}>{m.label}</T>
                    {m.n ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream} style={{ lineHeight: 13 }}>{m.n > 99 ? "99+" : m.n}</T></View> : m.out ? <Icon name="open" size={14} color={c.muted} /> : null}
                  </Pressable>
                  {sel && subs && subs.length > 1 ? <View style={{ marginTop: 3, marginBottom: 8, gap: 1 }}>{subs.map((x) => (
                    <Pressable key={x.key} accessibilityRole="tab" accessibilityState={{ selected: x.on }} onPress={x.onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 32, paddingLeft: 41, paddingRight: 12, borderRadius: rad.md, outlineStyle: "none", backgroundColor: !x.on && (st.pressed || (st as { hovered?: boolean }).hovered || (st as { focused?: boolean }).focused) ? c.soft : "transparent" } as object)}>
                      <T size={14.5} weight={x.on ? "bold" : "semi"} asis lines={1} color={x.on ? c.ink : c.muted2} style={{ flex: 1 }}>{x.label}</T>{x.n ? <T size={12} weight="black" color={c.alert}>{x.n}</T> : null}
                    </Pressable>))}</View> : null}
                </View>
                );
              })}
            </View>
          ))}
          {foot}
        </ScrollView>
      </View></Shade>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ScrollView onScroll={follow} scrollEventThrottle={50} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: max + 76, paddingHorizontal: 38, paddingTop: 22, paddingBottom: list.length > 1 ? 120 : 40, gap: 12 }}>
          <View ref={main as never} style={{ marginBottom: -12 }} />
          {(one ? list.filter((x) => x.key === (list.some((y) => y.key === seen) ? seen : list[0]?.key)) : list).map((x, i) => <View key={`${on}/${x.key}`} style={i ? { marginTop: 22, paddingTop: 22, borderTopWidth: 1, borderTopColor: c.div } : null}><Near id={x.key} first={!i}>{() => <><MenuTitle sub={x.sub} right={x.right}>{x.label}</MenuTitle>{x.body()}</>}</Near></View>)}
          {children}
        </ScrollView>
        <View style={{ position: "absolute", top: 14, right: 14 }}><CloseEsc /></View>
      </View>
    </View>
  );
}
/** the name of what's open, with anything you can do to it at the right */
export function MenuTitle({ children, sub, right }: { children: string; sub?: string; right?: ReactNode }) {
  const c = useColors();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36, paddingRight: 30 }}><View style={{ flex: 1, gap: 2 }}><T size={22} weight="display" asis>{children}</T>{sub ? <T size={14.5} color={c.muted2}>{sub}</T> : null}</View>{right}</View>;
}

/** A section that is a popup on a phone and simply the right-hand side on a computer. */
export function Pane({ open, onClose, title, sub, max, children }: { open: boolean; onClose: () => void; title: string; sub?: string; max?: `${number}%`; children: ReactNode }) {
  const wide = useWide();
  if (!wide) return <Sheet open={open} onClose={onClose} title={title} sub={sub} max={max}>{children}</Sheet>;
  if (!open) return null;
  return <View style={{ gap: 12 }}><MenuTitle sub={sub}>{title}</MenuTitle>{children}</View>;
}
