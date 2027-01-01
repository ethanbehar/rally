// Full screen, from anywhere: pictures and videos.
// openPhoto(uri) or openPhoto([uris], start): the whole picture on black, never cropped. With several, swipe (or the
// arrows, or the keyboard) to the next and back, with a count at the top. Pinch to zoom on a phone; tap or x to close.
// openVideo(link): YouTube, Vimeo, TikTok, Instagram and Loom links play right here instead of leaving rally.
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Animated, Linking, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSwipeAway } from "@/hooks/useSwipeAway";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Clip } from "@/components/Clip";
import { Player } from "@/components/Player";
import { playerFor, linkFor } from "@/lib/orgBlocks";

type State = { kind: "photos"; uris: string[]; at: number } | { kind: "video"; src: string } | null;
let show: ((s: State) => void) | null = null;
export const openPhoto = (uris: string | string[], start = 0) => {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length) show?.({ kind: "photos", uris: list, at: Math.max(0, Math.min(start, list.length - 1)) });
};
/** Plays a video link in rally when it can; otherwise opens it. */
export const openVideo = (link?: string | null) => {
  const src = playerFor(link);
  if (src && show) show({ kind: "video", src });
  else { const u = linkFor(link); if (u) Linking.openURL(u).catch(() => {}); }
};

const glass = Platform.OS === "web" ? ({ backdropFilter: "blur(12px)" } as object) : null;
const CREAM = "#FFFDF6";

export function PhotoViewer() {
  const [s, setS] = useState<State>(null);
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pager = useRef<import("react").ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(0);
  useEffect(() => { show = setS; return () => { show = null; }; }, []);
  const away = useSwipeAway(() => setS(null), s?.kind === "photos");
  useEffect(() => { if (s?.kind === "photos") { setAt(s.at); setTimeout(() => pager.current?.scrollTo({ x: s.at * W, animated: false }), 0); } }, [s]);   // eslint-disable-line react-hooks/exhaustive-deps
  const go = (i: number) => { if (s?.kind !== "photos") return; const n = Math.max(0, Math.min(i, s.uris.length - 1)); setAt(n); pager.current?.scrollTo({ x: n * W, animated: true }); };
  useEffect(() => {
    if (Platform.OS !== "web" || !s) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setS(null); else if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  if (!s) return null;
  const close = () => setS(null);
  const top = Math.max(insets.top, 12) + 6;
  const round = (side: "left" | "right" | "close") => ({ position: "absolute" as const, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.18)", alignItems: "center" as const, justifyContent: "center" as const, ...(glass ?? {}),
    ...(side === "close" ? { right: 14, top } : { [side]: 12, top: H / 2 - 20 }) });
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1 }}>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(12,9,7,0.96)" }, s.kind === "photos" ? away.fade : null]} />
        {s.kind === "photos" ? (
          <Animated.View style={[{ flex: 1 }, away.move]} {...away.handlers}>
            <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
              onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))} style={{ flex: 1 }}
              {...(Platform.OS === "web" ? ({ dataSet: { snapx: "1" } } as object) : {})}>
              {s.uris.map((uri, i) => (
                <ScrollView key={uri + i} maximumZoomScale={4} minimumZoomScale={1} centerContent bouncesZoom showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
                  style={{ width: W, height: H }} contentContainerStyle={{ width: W, height: H, alignItems: "center", justifyContent: "center" }}>
                  <Pressable accessibilityLabel="Close" onPress={close} style={{ width: W, height: H }}>
                    {/\.(mp4|mov|webm|m4v)$/i.test(uri) ? <View style={{ width: W, height: H, justifyContent: "center" }}><Clip uri={uri} style={{ borderRadius: 0, aspectRatio: undefined, height: Math.round(H * 0.72) }} /></View> : <Image source={{ uri }} style={{ width: W, height: H }} contentFit="contain" />}
                  </Pressable>
                </ScrollView>
              ))}
            </ScrollView>
            {s.uris.length > 1 ? (
              <>
                <View pointerEvents="none" style={{ position: "absolute", top: top + 10, left: 0, right: 0, alignItems: "center" }}>
                  <Text style={{ color: CREAM, fontSize: 14, fontWeight: "700", opacity: 0.85 }}>{at + 1} / {s.uris.length}</Text>
                </View>
                {Platform.OS === "web" && at > 0 ? <Pressable accessibilityLabel="Previous photo" onPress={() => go(at - 1)} style={round("left")}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={CREAM} stroke={2.6} /></View></Pressable> : null}
                {Platform.OS === "web" && at < s.uris.length - 1 ? <Pressable accessibilityLabel="Next photo" onPress={() => go(at + 1)} style={round("right")}><Icon name="chevron" size={15} color={CREAM} stroke={2.6} /></Pressable> : null}
              </>
            ) : null}
          </Animated.View>
        ) : (
          <View style={{ flex: 1, justifyContent: "center", paddingTop: top + 40, paddingBottom: insets.bottom + 20 }}>
            <Player src={s.src} width={W} height={Math.min(H - top - 80, /tiktok|instagram/.test(s.src) ? H * 0.82 : W * 0.5625)} />
          </View>
        )}
        <Pressable accessibilityLabel="Close" onPress={close} hitSlop={10} style={round("close")}>
          <Icon name="close" size={16} color={CREAM} stroke={2.6} />
        </Pressable>
      </View>
    </Modal>
  );
}
