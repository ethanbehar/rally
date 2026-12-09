import * as Clipboard from "expo-clipboard";
import { Platform, Share } from "react-native";
import { toastOut } from "@/components/ui";

/** Hand out a link with nothing around it, so it pastes cleanly into a browser, a bio or a chat (the preview card
 *  carries the name). On the web it's copied; on a phone the share sheet gets just the link. Returns "copied" on web. */
export async function shareUrl(url: string): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") { await Clipboard.setStringAsync(url); toastOut.show?.("link copied"); return "copied"; }
    await Share.share(Platform.OS === "ios" ? { url } : { message: url });
    return "shared";
  } catch { return "failed"; }
}
