// Drag a full-screen photo up or down to put it away, like the Photos app: it follows your finger, the black behind it
// fades as it goes, and past about a fifth of the screen (or with a quick flick) it closes; otherwise it springs back.
// Sideways drags are left alone, so swiping to the next photo still works.
import { useMemo, useRef } from "react";
import { Animated, PanResponder, useWindowDimensions } from "react-native";

export function useSwipeAway(onClose: () => void, enabled = true) {
  const { height: H } = useWindowDimensions();
  const y = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose); close.current = onClose;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => enabled && Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4,
    onMoveShouldSetPanResponderCapture: (_, g) => enabled && Math.abs(g.dy) > 14 && Math.abs(g.dy) > Math.abs(g.dx) * 2,
    onPanResponderMove: (_, g) => y.setValue(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dy) > H * 0.18 || Math.abs(g.vy) > 0.9) {
        Animated.timing(y, { toValue: (g.dy >= 0 ? 1 : -1) * H, duration: 180, useNativeDriver: true }).start(() => { close.current(); y.setValue(0); });
      } else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, useNativeDriver: true }).start(),
  }), [enabled, H, y]);
  const fade = y.interpolate({ inputRange: [-H * 0.5, 0, H * 0.5], outputRange: [0.25, 1, 0.25], extrapolate: "clamp" });
  return {
    handlers: pan.panHandlers,
    /** on the picture */ move: { transform: [{ translateY: y }, { scale: y.interpolate({ inputRange: [-H, 0, H], outputRange: [0.8, 1, 0.8], extrapolate: "clamp" }) }] },
    /** on the black behind it */ fade: { opacity: fade },
  };
}
