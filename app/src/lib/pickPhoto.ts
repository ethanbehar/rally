import * as ImagePicker from "expo-image-picker";

/** Choose a photo and crop it to a shape. Gives back a local file to upload, or null if they backed out.
 *  On a phone the system's own crop screen does the cropping. */
export async function pickPhoto(aspect: [number, number]): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect, quality: 0.85 });
  return r.canceled ? null : r.assets[0].uri;
}
