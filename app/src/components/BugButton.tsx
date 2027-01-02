// Something broke, or could be better: one press from your own page (and from the strip on a computer). It sends which screens you
// were just on and any error with it, so "it didn't work" is enough. Shaking the phone isn't how, because a web app on an iPhone has
// to ask to feel it move first.
import { useState } from "react";
import { Animated, Pressable } from "react-native";
import { Icon } from "@/components/Icon";
import { SuggestSheet } from "@/components/SuggestSheet";
import { navGone } from "@/lib/nav";
import { shadow, useColors } from "@/lib/theme";

export const useBug = () => { const [open, setOpen] = useState(false); return { show: () => setOpen(true), sheet: <SuggestSheet open={open} onClose={() => setOpen(false)} start="bug" only={["bug", "app"]} /> }; };
export function BugButton({ bottom }: { bottom: number }) {
  const c = useColors(), bug = useBug();
  return <>
    <Animated.View style={{ position: "absolute", right: 18, bottom, transform: [{ translateY: navGone.interpolate({ inputRange: [0, 1], outputRange: [0, 200] }) }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Report a bug or an idea" onPress={bug.show} {...({ dataSet: { rise: "1" } } as object)} style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: c.card, borderWidth: 1, borderColor: c.glassLine, ...shadow.fab, transform: [{ scale: pressed ? 0.94 : 1 }] })}><Icon name="flag" size={20} color={c.ink} stroke={2.1} /></Pressable>
    </Animated.View>
    {bug.sheet}
  </>;
}
