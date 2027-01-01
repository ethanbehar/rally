// Several photos and clips from the phone in one go (the browser has its own version in pickMedia.web.ts).
import * as ImagePicker from "expo-image-picker";

export type PickedMedia = { uri: string; video: boolean; mime: string | null };
export async function pickMedia(limit: number, only?: "video"): Promise<PickedMedia[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: only ? ["videos"] : ["images", "videos"], quality: 0.85, allowsMultipleSelection: limit > 1, selectionLimit: limit, videoMaxDuration: 60 });
  return r.canceled ? [] : r.assets.slice(0, limit).map((a) => ({ uri: a.uri, video: a.type === "video" || /^video\//.test(a.mimeType ?? ""), mime: a.mimeType ?? null }));
}
