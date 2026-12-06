// Reads a rally code with the camera: someone's pass (opens their profile, where you can add them) or an event's
// door code (checks you in). Anything that isn't a rally link is ignored.
import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { T } from "@/components/ui";
import { useColors, rad, fx } from "@/lib/theme";

const HOSTS = new Set(["rallyu.app", "www.rallyu.app", process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"]);

export function Scanner({ on, onLink }: { on: boolean; onLink: (path: string) => void }) {
  const c = useColors();
  const video = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<"starting" | "live" | "blocked" | "other">("starting");
  const cb = useRef(onLink); cb.current = onLink;
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null, raf = 0, stop = false, lastMiss = 0;
    const canvas = document.createElement("canvas");
    const look = () => {
      if (stop) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        // a small frame is plenty for a code and keeps the phone cool
        const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w);
        canvas.width = w; canvas.height = h;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        if (g) {
          g.drawImage(v, 0, 0, w, h);
          const hit = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
          if (hit?.data) {
            try {
              const u = new URL(hit.data);
              if (HOSTS.has(u.hostname)) { stop = true; cb.current(u.pathname + u.search); return; }
            } catch { /* not a link */ }
            if (Date.now() - lastMiss > 2500) { lastMiss = Date.now(); setState("other"); setTimeout(() => !stop && setState("live"), 1800); }
          }
        }
      }
      raf = requestAnimationFrame(look);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current; if (!v) return;
        v.srcObject = stream; v.setAttribute("playsinline", "true"); await v.play().catch(() => {});
        setState("live"); look();
      } catch { setState("blocked"); }
    })();
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: 260, borderRadius: rad.xl, overflow: "hidden", backgroundColor: "#2a2420", alignItems: "center", justifyContent: "center" }}>
        <video ref={video} muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        {state === "live" || state === "other" ? <View pointerEvents="none" style={{ width: 170, height: 170, borderRadius: 26, borderWidth: 3, borderColor: "rgba(255,253,246,0.9)" }} /> : null}
        {state === "starting" ? <T size={13.5} color={fx.cream}>starting your camera…</T> : null}
        {state === "blocked" ? <View style={{ padding: 20 }}><T size={14} color={fx.cream} center>rally can't use your camera. allow it in your browser's settings, or scan with your phone's camera app instead.</T></View> : null}
      </View>
      <T size={12.5} color={c.muted2} center>{state === "other" ? "that isn't a rally code" : "a friend's pass adds them · an event's door code checks you in"}</T>
    </View>
  );
}
