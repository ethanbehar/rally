import { pol } from "@/lib/frost";
// The wall: one small mark from everyone at the school, left when they joined (or later, from here). It's the whole
// screen, like a pinboard: marks scattered as if stuck up by hand, no tiles or outlines. With few marks they're big;
// as more go up they shrink to fit, and once they'd get too small the board grows and scrolls. Tap (or hover) a mark
// for a small bubble with whose it is, the way the map shows a pin; your own bubble has change / remove.
import { FoundingBadge } from "@/components/Founding";
import { Overlay } from "@/components/Overlay";
import { ReportSheet } from "@/components/ReportSheet";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import { DrawView, rideMark } from "@/components/Draw";
import { Icon, type IconName } from "@/components/Icon";
import { MarkMaker } from "@/components/MarkMaker";
import { useHomeLook } from "@/components/HomeExtras";
import { Avatar, Loading, Sheet, T, useToast, ModOnly } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, useIsDark, rad, shadow } from "@/lib/theme";

// a sticker is drawn in the ink that goes with the colour it was picked in, with no tile behind it
const STICKER_INK: Record<string, string> = { "#E3E9EF": "#6699a4", "#DCE5D2": "#7FA06C", "#F6E7CC": "#D18F2A", "#ffd5d8": "#C2737B", "#F3B9A6": "#C4614F", "#EBD7C3": "#94603B", "#C9E2E8": "#6699a4", "#FFF0C4": "#D18F2A" };
// the same scatter every time for the same mark
const rnd = (seed: string, k: number) => { let h = 2166136261 ^ k; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

// on the web, a slight wobble on the stickers' lines so they read as drawn by hand, like the drawings next to them
function useRoughFilter() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined" || document.getElementById("rl-rough")) return;
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    box.innerHTML = '<svg><filter id="rl-rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter></svg>';
    box.id = "rl-rough";
    document.body.appendChild(box);
  }, []);
}

function Mark({ m, size }: { m: api.Mark; size: number }) {
  if (m.kind !== "sticker" || !m.sticker) return <DrawView strokes={m.strokes} size={size} />;
  if (rideMark(m.sticker)) return <DrawView sticker={m.sticker} size={size} who={{ name: m.name, path: m.avatar_path, id: m.user_id }} />;
  const ink = STICKER_INK[m.color ?? ""] ?? "#4E3A2E";
  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, Platform.OS === "web" ? ({ filter: "url(#rl-rough)" } as object) : null]}>
      <Icon name={m.sticker as IconName} size={Math.round(size * 0.7)} color={ink} stroke={2.6} />
    </View>
  );
}

export default function Wall() {
  const c = useColors();
  const dark = useIsDark();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const look = useHomeLook();
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const wall = useQuery({ queryKey: ["drawField", null], queryFn: () => api.drawField(null) });
  const [pick, setPick] = useState<api.Mark | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const [making, setMaking] = useState(false);
  const [friendsOn, setFriendsOn] = useState(false);
  useRoughFilter();
  const marks = wall.data ?? [];
  const mine = marks.find((m) => m.mine) ?? null;
  // the wall is drawings only: stickers (the planes, the rides) belong to other boards
  const up = marks.filter((m) => m.kind !== "sticker" && (m.status === "approved" || m.mine));
  const friendCount = up.filter((m) => m.friend).length;
  const done = () => { setMaking(false); wall.refetch(); look.refetch(); };

  // the board: as big as the screen; marks shrink to fit until they'd be too small, then the board grows and scrolls
  const W = Math.min(width, 720), top = insets.top + 64, bottom = insets.bottom + 92;
  const H = Math.max(300, height - top - bottom);
  const layout = useMemo(() => {
    const n = Math.max(1, up.length);
    let cell = Math.max(50, Math.min(128, Math.sqrt((W * H) / n)));
    const cols = Math.max(1, Math.floor((W - 16) / cell));
    cell = (W - 16) / cols;
    const rows = Math.ceil(n / cols);
    // a shuffled order, so the founders' marks and the newest aren't all bunched in one corner
    const order = [...up].sort((a, b) => rnd(a.id, 7) - rnd(b.id, 7));
    const spots = order.map((m, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const s = cell * (0.66 + rnd(m.id, 1) * 0.26);
      return { m, s, x: 8 + col * cell + (cell - s) / 2 + (rnd(m.id, 2) - 0.5) * cell * 0.44, y: row * cell + (cell - s) / 2 + (rnd(m.id, 3) - 0.5) * cell * 0.44, r: (rnd(m.id, 4) - 0.5) * 30 };
    });
    return { spots, h: Math.max(H, rows * cell + 40), cell };
  }, [up, W, H]);

  const shown = pick ?? (hover ? up.find((m) => m.id === hover) ?? null : null);
  const spot = shown ? layout.spots.find((s) => s.m.id === shown.id) : null;
  const board = dark ? "#2A2522" : "#FBF8F1", dots = dark ? "rgba(255,240,220,0.09)" : "rgba(78,68,64,0.12)";

  // in an Overlay (its own layer on the web), so opened from a popup like settings it lands on top, not behind it
  return (
    <Overlay onClose={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
    <View style={{ flex: 1, backgroundColor: board }}>
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: bottom, alignItems: "center" }} onScrollBeginDrag={() => setPick(null)}>
        <Pressable accessible={false} onPress={() => setPick(null)} style={{ width: W, height: layout.h }}>
          {/* a dotted board, like a whiteboard */}
          <Svg width={W} height={layout.h} style={{ position: "absolute", left: 0, top: 0 }}>
            <Defs><Pattern id="dots" width={22} height={22} patternUnits="userSpaceOnUse"><Circle cx={2} cy={2} r={1.3} fill={dots} /></Pattern></Defs>
            <Rect width={W} height={layout.h} fill="url(#dots)" />
          </Svg>
          {wall.isLoading ? <Loading /> : !up.length ? (
            <View style={{ position: "absolute", left: 0, right: 0, top: H / 2 - 30, alignItems: "center" }}><T size={15} weight="bold" color={c.muted2}>nobody's here yet. be first.</T></View>
          ) : layout.spots.map(({ m, s, x, y, r }) => {
            const faded = m.status === "pending" ? 0.45 : friendsOn && !m.friend && !m.mine ? 0.15 : 1;
            return (
              <Pressable key={m.id} accessibilityLabel={`${m.mine ? "Your" : m.name + "'s"} mark`} onPress={() => setPick(pick?.id === m.id ? null : m)}
                onHoverIn={() => setHover(m.id)} onHoverOut={() => setHover((h) => (h === m.id ? null : h))}
                style={{ position: "absolute", left: x, top: y, width: s, height: s, opacity: faded, transform: [{ rotate: `${r}deg` }, { scale: shown?.id === m.id ? 1.12 : 1 }] }}>
                <Mark m={m} size={s} />
                {/* the first people here get a small gold dot */}
                {m.founding ? <View style={{ position: "absolute", right: s * 0.08, bottom: s * 0.08, width: 7, height: 7, borderRadius: 4, backgroundColor: "#E0A23A" }} /> : null}
              </Pressable>
            );
          })}
          {/* whose it is: a small bubble just above the mark, like a pin on the map */}
          {shown && spot ? (
            <View style={{ position: "absolute", left: Math.max(6, Math.min(W - 226, spot.x + spot.s / 2 - 110)), top: Math.max(4, spot.y - 50), width: 220, alignItems: "center" }} pointerEvents="box-none">
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingLeft: 5, paddingRight: 10, height: 38, borderRadius: 19, backgroundColor: c.card, ...shadow.lift }}>
                <Pressable onPress={() => { setPick(null); router.push(`/u/${shown.user_id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                  <Avatar name={shown.name} path={shown.avatar_path} id={shown.user_id} size={28} />
                  <T size={13.5} weight="black" asis lines={1} style={{ maxWidth: 110 }}>{shown.mine ? "you" : shown.name.split(" ")[0]}</T>
                </Pressable>
                {shown.founding ? <FoundingBadge /> : null}
                {pick?.id === shown.id ? (shown.mine ? (
                  <>
                    <T size={12.5} weight="bold" color={c.muted2} onPress={() => { setPick(null); setMaking(true); }}>change</T>
                    <T size={12.5} weight="bold" color={c.muted2} onPress={() => Alert.alert("take your drawing off the wall?", "you can draw a new one after", [{ text: "keep it", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { setPick(null); try { await api.drawingMineRemove(null); done(); toast("taken off the wall"); } catch (e) { toast(friendlyError(e)); } } }])}>remove</T>
                  </>
                ) : (
                  <>
                    {role.data === "admin" || role.data === "mod" ? null : <T size={12.5} weight="bold" color={c.muted2} onPress={() => { const t = { id: shown.id, name: shown.name }; setPick(null); setRep(t); }}>report</T>}
                    {role.data === "admin" || role.data === "mod" ? <ModOnly label="mods" /> : null}
                    {role.data === "admin" || role.data === "mod" ? <T size={12.5} weight="bold" color={c.alert} onPress={() => { const id = shown.id; Alert.alert("take this drawing down?", "the person who drew it is told", [{ text: "keep it", style: "cancel" }, { text: "take it down", style: "destructive", onPress: async () => { setPick(null); try { await api.drawingReview(id, false); wall.refetch(); toast("taken down · they've been told"); } catch (e) { toast(friendlyError(e)); } } }]); }}>take down</T> : null}
                  </>
                )) : null}
              </View>
              <View style={{ width: 10, height: 10, marginTop: -5, backgroundColor: c.card, transform: [{ rotate: "45deg" }] }} />
            </View>
          ) : null}
        </Pressable>
      </ScrollView>

      {/* floating header: back, the count, find your friends */}
      <View style={{ position: "absolute", left: 12, right: 12, top: insets.top + 10, flexDirection: "row", alignItems: "center", gap: 8 }} pointerEvents="box-none">
        <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: "center", justifyContent: "center", ...shadow.lift }}><Icon name="back" size={17} color={c.ink} /></Pressable>
        <View style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.card, justifyContent: "center", ...shadow.lift }}>
          <T size={14.5} weight="black">the wall <T size={13} weight="bold" color={c.muted2}>· {up.length}</T></T>
        </View>
        <View style={{ flex: 1 }} />
        {friendCount ? (
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: friendsOn }} onPress={() => setFriendsOn(!friendsOn)} style={{ height: 40, paddingHorizontal: 13, borderRadius: 20, justifyContent: "center", ...pol(c, friendsOn ? c.ink : c.card), ...shadow.lift }}>
            <T size={12.5} weight="bold" color={friendsOn ? c.bg : c.ink}>{friendsOn ? "your friends" : `friends · ${friendCount}`}</T>
          </Pressable>
        ) : null}
      </View>

      {/* your mark: leave one, or it's waiting for a look */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 20, alignItems: "center" }} pointerEvents="box-none">
        {mine && mine.status === "pending" ? (
          <View style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.card, justifyContent: "center", ...shadow.lift }}><T size={13.5} weight="bold" color={c.muted2}>yours is waiting for a quick look</T></View>
        ) : !mine && !wall.isLoading ? (
          <Pressable accessibilityRole="button" onPress={() => setMaking(true)} style={({ pressed }) => ({ height: 50, paddingHorizontal: 22, borderRadius: 25, ...pol(c, c.ink), flexDirection: "row", alignItems: "center", gap: 8, transform: [{ scale: pressed ? 0.96 : 1 }], ...shadow.fab })}>
            <Icon name="edit" size={16} color={c.bg} /><T size={15} weight="bold" color={c.bg}>leave your mark</T>
          </Pressable>
        ) : null}
      </View>

      <Sheet open={making} onClose={() => setMaking(false)} title={mine ? "change your mark" : "leave your mark"}>
        <MarkMaker week={null} label={mine ? "replace mine" : "put it up"} onDone={done} />
      </Sheet>
      <ReportSheet target={rep ? { type: "drawing", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </View>
    </Overlay>
  );
}
