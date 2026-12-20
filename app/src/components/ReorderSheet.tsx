import { pol } from "@/lib/frost";
// "Reorder channels" for officers: the org's channels and categories as one list. Drag a channel by its handle to
// move it, including up or down past a category's name to put it in that category; categories move with the arrows
// beside them (taking their channels along). Nothing changes for anyone until you tap done.
import { chanName } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { tap } from "@/lib/haptics";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Loading, Row, Sheet, T, useToast } from "./ui";

type Item = { kind: "cat"; name: string | null } | { kind: "chan"; id: string; name: string; forum: boolean; locked: boolean };
const H = 46;   // every row is this tall, so a drag can tell which slot it's over

export function ReorderSheet({ orgId, open, onClose }: { orgId: string | null; open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [lift, setLift] = useState(-1);
  const [over, setOver] = useState(-1);
  const dy = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!open || !orgId) { setItems(null); return; }
    api.channelLayout(orgId).then(({ cats, chans }) => {
      const all = [...cats]; for (const ch of chans) if (ch.category && !all.includes(ch.category)) all.push(ch.category);
      const row = (ch: (typeof chans)[number]): Item => ({ kind: "chan", id: ch.id, name: chanName(ch.name), forum: ch.forum, locked: ch.officers_only });
      const out: Item[] = [{ kind: "cat", name: null }, ...chans.filter((x) => !x.category).map(row)];
      for (const k of all) out.push({ kind: "cat", name: k }, ...chans.filter((x) => x.category === k).map(row));
      setItems(out);
    }).catch((e) => toast(friendlyError(e)));
  }, [open, orgId]);   // eslint-disable-line react-hooks/exhaustive-deps

  // where the dragged row would land: never above the top group's heading
  const live = useRef({ items: [] as Item[], from: -1, to: -1 });
  live.current.items = items ?? [];
  const pan = (i: number) => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { live.current.from = i; live.current.to = i; dy.setValue(0); setLift(i); setOver(i); tap(); },
    onPanResponderMove: (_e, g) => {
      dy.setValue(g.dy);
      const to = Math.max(1, Math.min(live.current.items.length - 1, i + Math.round(g.dy / H)));
      if (to !== live.current.to) { live.current.to = to; setOver(to); tap(); }
    },
    onPanResponderRelease: () => drop(),
    onPanResponderTerminate: () => drop(),
  });
  const drop = () => {
    const { from, to } = live.current;
    if (from >= 0 && to >= 0 && from !== to) setItems((list) => { const n = [...(list ?? [])]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; });
    live.current.from = -1; live.current.to = -1; dy.setValue(0); setLift(-1); setOver(-1);
  };
  // the other rows step aside while one is dragged over them
  const shift = (i: number) => (lift < 0 || i === lift ? 0 : lift < over && i > lift && i <= over ? -H : lift > over && i < lift && i >= over ? H : 0);
  // a category and everything under it, swapped with the category above or below
  const moveCat = (i: number, by: -1 | 1) => setItems((list) => {
    const l = [...(list ?? [])];
    const blocks: Item[][] = []; for (const it of l) { if (it.kind === "cat") blocks.push([it]); else blocks[blocks.length - 1].push(it); }
    const b = blocks.findIndex((bl) => bl[0] === l[i]); const j = b + by;
    if (b < 1 || j < 1 || j >= blocks.length) return l;
    [blocks[b], blocks[j]] = [blocks[j], blocks[b]];
    return blocks.flat();
  });
  const save = async () => {
    if (!items || !orgId) return;
    setBusy(true);
    const cats: string[] = [], ids: string[] = [], of: (string | null)[] = [];
    let cur: string | null = null;
    for (const it of items) { if (it.kind === "cat") { cur = it.name; if (it.name) cats.push(it.name); } else { ids.push(it.id); of.push(cur); } }
    try { await api.setChannelLayout(orgId, cats, ids, of); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); onClose(); toast("saved"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const catCount = (items ?? []).filter((x) => x.kind === "cat" && x.name).length;
  return (
    <Sheet open={open} onClose={onClose} title="reorder channels" sub="drag by the handle · drop a channel under a category to put it there"
      footer={<View style={{ marginHorizontal: 14 }}><Button label="done" disabled={!items || busy} onPress={save} /></View>}>
      {!items ? <Loading /> : (
        <View style={{ height: items.length * H }}>
          {items.map((it, i) => {
            const style = { position: "absolute" as const, left: 0, right: 0, top: i * H, height: H, zIndex: i === lift ? 5 : 0, transform: [{ translateY: i === lift ? dy : shift(i) }] };
            if (it.kind === "cat") {
              const k = items.slice(0, i + 1).filter((x) => x.kind === "cat" && x.name).length;   // which category this is, from 1
              return (
                <Animated.View key={"cat:" + (it.name ?? "-")} style={style}>
                  <Row gap={6} style={{ height: H, paddingHorizontal: 6 }}>
                    <T size={13.5} weight="bold" color={c.muted2} asis style={{ flex: 1 }}>{it.name ?? "top (no category)"}</T>
                    {it.name ? (
                      <>
                        <Pressable accessibilityLabel={`Move ${it.name} up`} disabled={k <= 1} hitSlop={6} onPress={() => moveCat(i, -1)} style={{ width: 32, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, c.soft), opacity: k <= 1 ? 0.35 : 1 }}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
                        <Pressable accessibilityLabel={`Move ${it.name} down`} disabled={k >= catCount} hitSlop={6} onPress={() => moveCat(i, 1)} style={{ width: 32, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, c.soft), opacity: k >= catCount ? 0.35 : 1 }}><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
                      </>
                    ) : null}
                  </Row>
                </Animated.View>
              );
            }
            const up = i === lift;
            return (
              <Animated.View key={it.id} style={style}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: H - 6, marginTop: 3, paddingLeft: 12, borderRadius: rad.md, backgroundColor: c.card, ...(up ? { shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } } : {}) }}>
                  {it.forum ? <Icon name="chat" size={15} color={c.muted} /> : <T size={18} color={c.muted} style={{ width: 15, textAlign: "center" }}>#</T>}
                  <T size={15.5} weight="semi" asis lines={1} style={{ flex: 1 }}>{it.name}</T>
                  {it.locked ? <Icon name="lock" size={12} color={c.muted} /> : null}
                  {/* the handle: put your finger here and drag */}
                  <View {...pan(i).panHandlers} accessibilityLabel={`Drag ${it.name}`} style={{ width: 48, height: H - 6, alignItems: "center", justifyContent: "center" }}>
                    <Icon name="list" size={16} color={c.muted2} />
                  </View>
                </View>
              </Animated.View>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}
