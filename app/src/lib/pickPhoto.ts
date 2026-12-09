import * as ImagePicker from "expo-image-picker";

/** Choose a photo and crop it to a shape. Gives back a local file to upload, or null if they backed out.
 *  On a phone the system's own crop screen does the cropping. */
export async function pickPhoto(aspect: [number, number] | null): Promise<string | null> {
  // null: no cropping (a screenshot should arrive whole)
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: !!aspect, ...(aspect ? { aspect } : {}), quality: 0.85 });
  return r.canceled ? null : r.assets[0].uri;
}
