// A full-screen page that sits over the one it came from (a chat, a board). On the web it lives in its own layer
// at the top of the page, so nothing around it can shift it: it fills the whole screen, and with the keyboard up
// it fits exactly the part you can see (header at the top, message box right on the keyboard), like Discord.
import type { ReactNode } from "react";
import { Modal, Platform, View } from "react-native";
import { useVisibleArea } from "@/lib/keyboard";

export function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const seen = useVisibleArea();
  if (Platform.OS !== "web") return <View style={{ flex: 1 }}>{children}</View>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={seen ? { position: "absolute", left: 0, right: 0, top: seen.top, height: seen.height } : { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>{children}</View>
    </Modal>
  );
}
