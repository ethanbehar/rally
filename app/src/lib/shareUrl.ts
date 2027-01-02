import { shareHost } from "@/lib/shareHost";
import * as Clipboard from "expo-clipboard";
import { Platform, Share } from "react-native";
import { toastOut } from "@/components/ui";

/** Hand out a link with nothing around it, so it pastes cleanly into a browser, a bio or a chat (the preview card
 *  carries the name). The share panel gets just the link (the phone's, or the browser's on the web); a desktop browser without one copies it. Returns "copied" on web. */
/** Share a link: to friends in rally first, with other apps and "copy" in the same popup. Signed out, it goes straight to those. */
export async function shareUrl(url: string, title?: string): Promise<"copied" | "shared" | "failed"> {
  if (shareHost.open) { shareHost.open({ title: title ?? "", link: url.replace(/^https?:\/\/[^/]+/, "") || "/", outside: url }); return "shared"; }
  return shareOut(url);
}
/** straight to the phone or computer's own sharing (or copied, where there is none) */
export async function shareOut(url: string): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") {
      // phones (and safari) have a share panel: hand it just the link. desktops without one get it copied
      const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { share?: (d: { url: string }) => Promise<void> }) : null;
      if (nav?.share) { try { await nav.share({ url }); return "shared"; } catch (e) { if ((e as Error)?.name === "AbortError") return "shared"; } }
      await Clipboard.setStringAsync(url); toastOut.show?.("link copied"); return "copied";
    }
    await Share.share(Platform.OS === "ios" ? { url } : { message: url });
    return "shared";
  } catch { return "failed"; }
}
