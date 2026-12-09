// A full-screen photo viewer you swipe through, like a phone's photo app: one photo per page, side to side, with
// who added it and "3 of 40" at the top and whatever the album offers along the bottom. Arrow keys work on a laptop.
import { useSwipeAway } from "@/hooks/useSwipeAway";
import { Image } from "expo-image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FlatList, Modal, Platform, Pressable, View, useWindowDimensions, Animated } from "react-native";
import { Icon } from "./Icon";
import { Avatar, Row, T } from "./ui";
import { publicUrl } from "@/lib/supabase";
import { fx, rad } from "@/lib/theme";

export type SwipePhoto = { key: string; path: string; by?: string | null; byPath?: string | null; caption?: string | null };

export function PhotoSwiper({ photos, at, onAt, onClose, actions }: { photos: SwipePhoto[]; at: number | null; onAt: (i: number) => void; onClose: () => void;
  /** buttons along the bottom for the photo showing */ actions?: (p: SwipePhoto, i: number) => ReactNode }) {
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<SwipePhoto>>(null);
  const [shown, setShown] = useState(at ?? 0);
  const open = at !== null && !!photos.length;
  useEffect(() => { if (at !== null) setShown(at); }, [at]);
  // laptop: arrow keys move, escape closes
  useEffect(() => {
    if (!open || Platform.OS !== "web") return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const to = e.key === "ArrowRight" ? shown + 1 : e.key === "ArrowLeft" ? shown - 1 : -1;
      if (to >= 0 && to < photos.length) list.current?.scrollToIndex({ index: to, animated: true });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, shown, photos.length, onClose]);
  const away = useSwipeAway(onClose, open);
  const cur = photos[Math.min(shown, photos.length - 1)];
  const go = (i: number) => { if (i >= 0 && i < photos.length) list.current?.scrollToIndex({ index: i, animated: true }); };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,14,10,0.97)" }, away.fade]} />
        {open ? (
          <Animated.View style={[{ flex: 1 }, away.move]} {...away.handlers}>
          <FlatList ref={list} data={photos} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(p) => p.key}
            initialScrollIndex={at ?? 0} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} windowSize={3} initialNumToRender={1} maxToRenderPerBatch={2}
            onMomentumScrollEnd={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / width); setShown(i); onAt(i); }}
            onScroll={Platform.OS === "web" ? (e) => { const i = Math.round(e.nativeEvent.contentOffset.x / width); if (i !== shown) { setShown(i); onAt(i); } } : undefined} scrollEventThrottle={64}
            style={Platform.OS === "web" ? ({ scrollSnapType: "x mandatory" } as object) : undefined}
            renderItem={({ item }) => (
              <View style={[{ width, height, justifyContent: "center" }, Platform.OS === "web" ? ({ scrollSnapAlign: "start", scrollSnapStop: "always" } as object) : null]}>
                <Image source={{ uri: publicUrl("media", item.path)! }} style={{ width, height: height - 200 }} contentFit="contain" transition={120} />
              </View>
            )} />
          </Animated.View>
        ) : null}
        {/* on a laptop there's no swiping: arrows at the sides */}
        {Platform.OS === "web" && width > 700 && open ? (
          <>
            {shown > 0 ? <Pressable accessibilityLabel="Previous photo" onPress={() => go(shown - 1)} style={{ position: "absolute", left: 16, top: height / 2 - 24, width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,253,246,0.16)", alignItems: "center", justifyContent: "center" }}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={18} color={fx.cream} stroke={2.6} /></View></Pressable> : null}
            {shown < photos.length - 1 ? <Pressable accessibilityLabel="Next photo" onPress={() => go(shown + 1)} style={{ position: "absolute", right: 16, top: height / 2 - 24, width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,253,246,0.16)", alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={18} color={fx.cream} stroke={2.6} /></Pressable> : null}
          </>
        ) : null}
        <Row style={{ position: "absolute", top: 44, left: 16, right: 16 }}>
          <Row gap={8} style={{ flex: 1 }}>
            {cur?.by ? <><Avatar name={cur.by} path={cur.byPath} size={28} /><T size={13.5} weight="bold" color={fx.cream} asis>{cur.by.split(" ")[0]}</T></> : null}
            <T size={12.5} color="rgba(255,253,246,0.6)">{Math.min(shown, photos.length - 1) + 1} of {photos.length}</T>
          </Row>
          <Pressable accessibilityLabel="Close photo" hitSlop={12} onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.18)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={fx.cream} stroke={2.6} /></Pressable>
        </Row>
        <View style={{ position: "absolute", left: 16, right: 16, bottom: 34, gap: 10 }}>
          {cur?.caption ? <T size={14} color={fx.cream} asis center>{cur.caption}</T> : null}
          {cur && actions ? <Row gap={8}>{actions(cur, Math.min(shown, photos.length - 1))}</Row> : null}
        </View>
      </View>
    </Modal>
  );
}

/** A button for the bottom of the viewer. */
export function SwipeButton({ label, icon, onPress, main }: { label: string; icon: "download" | "chat" | "share" | "flag" | "trash" | "people"; onPress: () => void; main?: boolean }) {
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: main ? fx.cream : "rgba(255,253,246,0.16)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.8 : 1 })}>
      <Icon name={icon} size={15} color={main ? fx.ink : fx.cream} />
      <T size={13.5} weight="bold" color={main ? fx.ink : fx.cream}>{label}</T>
    </Pressable>
  );
}
