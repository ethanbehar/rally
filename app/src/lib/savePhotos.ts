// Taking photos out of an album, a few or all of them. On a phone they go through the share sheet, whose "save images" puts them in the
// camera roll; on a computer more than one comes as a zip. The photos are already squeezed, so the zip only wraps them.
import { Platform } from "react-native";

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipOf(files: { name: string; bytes: Uint8Array }[]): Uint8Array[] {
  const out: Uint8Array[] = [], list: Uint8Array[] = []; let at = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), sum = crc(f.bytes), n = f.bytes.length;
    const head = (central: boolean) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const s = (v: number) => { h.setUint16(p, v, true); p += 2; }, l = (v: number) => { h.setUint32(p, v, true); p += 4; };
      l(central ? 0x02014b50 : 0x04034b50); if (central) s(20); s(20); s(0x0800); s(0); s(0); s(0x21); l(sum); l(n); l(n); s(name.length); s(0); if (central) { s(0); s(0); s(0); l(0); l(at); } return new Uint8Array(h.buffer); };
    list.push(head(true), name); const top = head(false); out.push(top, name, f.bytes); at += top.length + name.length + n;
  }
  const size = list.reduce((t, x) => t + x.length, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return [...out, ...list, new Uint8Array(end.buffer)];
}
const down = (b: Blob, name: string) => { const u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); };
const tidy = (t: string) => t.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 50) || "album";
type Nav = Navigator & { canShare?: (d: { files: File[] }) => boolean };
/** this device can hand photos to other apps (every phone, and most computers) */
export const sharesFiles = () => { try { return Platform.OS === "web" && typeof navigator !== "undefined" && !!navigator.share && !!(navigator as Nav).canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] }); } catch { return false; } };
/** gets them ready first: a phone only opens its share sheet straight from a press, so that's a second step */
export async function getPhotos(urls: string[], title: string, each?: (n: number) => void): Promise<File[]> {
  const out: File[] = new Array(urls.length); let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(6, urls.length) }, async () => { while (next < urls.length) { const i = next++; const r = await fetch(urls[i]); if (!r.ok) throw new Error("one of them didn't load. try again"); const b = await r.blob(), type = b.type || "image/jpeg", ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg"; out[i] = new File([b], `${tidy(title)} ${i + 1}.${ext}`, { type }); each?.(++done); } }));
  return out;
}
export async function shareFiles(files: File[]) { try { await navigator.share({ files }); return true; } catch (e) { if ((e as { name?: string })?.name === "AbortError") return false; throw e; } }
export async function downloadFiles(files: File[], title: string) {
  if (files.length === 1) { down(files[0], files[0].name); return; }
  const parts = zipOf(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))); down(new Blob(parts as BlobPart[], { type: "application/zip" }), `${tidy(title)}.zip`);
}
