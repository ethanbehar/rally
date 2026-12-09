import { WebView } from "react-native-webview";
/** A video site's own player, in place. */
export function Player({ src, width, height }: { src: string; width: number; height: number }) {
  return <WebView source={{ uri: src }} style={{ width, height, backgroundColor: "#000" }} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsFullscreenVideo />;
}
