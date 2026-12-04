// Pick photos from the phone and add them to an event's album. Gives back how many went up (0 if they backed out).
import * as ImagePicker from "expo-image-picker";
import * as api from "@/lib/api";
import { uploadImage } from "@/lib/supabase";

export async function addPhotosTo(eventId: string, onUploading?: (n: number) => void): Promise<number> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: true, selectionLimit: 20 });
  if (r.canceled || !r.assets.length) return 0;
  const picked = r.assets.slice(0, 20);
  onUploading?.(picked.length);
  const paths: string[] = [];
  for (const a of picked) paths.push(await uploadImage("media", a.uri, "recaps"));
  await api.addEventPhotos(eventId, paths);
  return paths.length;
}
