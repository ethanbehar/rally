import { useEffect, useRef } from "react";
import { View } from "react-native";

/** A video as a moving picture: muted, looping, filling its box, and only playing while it's on screen (so a feed of
 *  them doesn't run twenty videos at once). Sound and controls are on the event page's own player. */
export function LoopVideo({ uri, poster }: { uri: string; poster?: string | null }) {
  const v = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = v.current; if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio > 0.4) el.play().catch(() => {}); else el.pause(); }, { threshold: [0, 0.4, 1] });
    io.observe(el); return () => io.disconnect();
  }, [uri]);
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
      <video ref={v} src={uri} poster={poster ?? undefined} muted loop playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </View>
  );
}
