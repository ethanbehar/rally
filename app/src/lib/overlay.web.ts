// Draws a share overlay onto a 1080 × 1920 canvas (a story's size) and hands back a JPEG: the photo filling the frame,
// the words in rally's own type, a tiny duck and "rally". It mirrors OverlayPreview (components/ShareOverlay.tsx) line for
// line at 1080/390 scale, so what you see in the app is what gets saved.
import { Asset } from "expo-asset";
import { fonts } from "@/lib/theme";
import type { OverlayLook, OverlaySpec } from "./overlayTypes";

// (the shared types live in overlayTypes: on the web "./overlay" is this very file)
export { LOOKS, type OverlayLook, type OverlaySpec } from "./overlayTypes";

const W = 1080, H = 1920, K = W / 390;
const CREAM = "#FBF6EE", SOFT = "#E8DFD2", INK = "#4E3A2E", MUTED = "#6E5A50";

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("couldn't open that photo")); i.src = src; });

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines = 3) {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= max || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const cut = lines.slice(0, maxLines); cut[maxLines - 1] = cut[maxLines - 1].replace(/.{0,2}$/, "…"); return cut; }
  return lines;
}

export async function renderOverlay(photo: string, look: OverlayLook, spec: OverlaySpec): Promise<Blob | null> {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"); if (!ctx) return null;
  const display = (px: number) => `700 ${Math.round(px * K)}px "${fonts.displayBold}", "Outfit", sans-serif`;
  const body = (px: number, bold = false) => `${bold ? 700 : 600} ${Math.round(px * K)}px "${bold ? fonts.bodyBold : fonts.bodySemi}", "Figtree", sans-serif`;
  // the app's fonts are already on the page; make sure the two used here are ready before measuring
  await Promise.all([document.fonts.load(display(40)), document.fonts.load(body(17)), document.fonts.load(body(13, true))]).catch(() => {});
  const [img, duck] = await Promise.all([load(photo), load(Asset.fromModule(require("../../assets/duck/plain.png")).uri).catch(() => null)]);

  // the photo, filling the frame
  const s = Math.max(W / img.width, H / img.height), dw = img.width * s, dh = img.height * s;
  ctx.fillStyle = "#0b1020"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  const shadow = (on: boolean) => { ctx.shadowColor = on ? "rgba(0,0,0,0.55)" : "transparent"; ctx.shadowBlur = on ? 10 * K : 0; ctx.shadowOffsetY = on ? K : 0; };
  const mark = (x: number, y: number, color: string, size = 26) => {      // the duck and "rally", top-left at x,y
    if (duck) ctx.drawImage(duck, x, y, size * K, size * K);
    ctx.fillStyle = color; ctx.font = display(size * 0.65); ctx.textBaseline = "middle";
    ctx.fillText("rally", x + (size + 7) * K, y + (size * K) / 2 + K);
    ctx.textBaseline = "alphabetic";
  };
  const left = 26 * K, maxW = W - 52 * K;

  if (look === "sticker") {
    // a cream card, tilted, with the words in ink
    ctx.font = display(34);
    const cardW = 232 * K, pad = 18 * K, lines = wrap(ctx, spec.n ? `${spec.n} ${spec.title}` : spec.title, cardW - pad * 2, 4);
    const cardH = 16 * K + 19 * K + lines.length * 36 * K + 40 * K + 12 * K;
    ctx.save();
    ctx.translate(34 * K + cardW / 2, 150 * K + cardH / 2); ctx.rotate((-4 * Math.PI) / 180); ctx.translate(-cardW / 2, -cardH / 2);
    ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 18 * K; ctx.shadowOffsetY = 6 * K;
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.roundRect(0, 0, cardW, cardH, 14 * K); ctx.fill();
    shadow(false);
    let y = 16 * K + 13 * K;
    ctx.fillStyle = MUTED; ctx.font = body(13, true); ctx.fillText(spec.kicker, pad, y);
    ctx.fillStyle = INK; ctx.font = display(34);
    for (const l of lines) { y += 36 * K; ctx.fillText(l, pad, y); }
    mark(pad, y + 14 * K, INK, 22);
    ctx.restore();
  } else if (look === "big") {
    // top of the frame: a big number when there is one, then the name
    shadow(true);
    let y = 86 * K;
    ctx.fillStyle = CREAM;
    if (spec.n) {
      ctx.font = display(96); y += 78 * K; ctx.fillText(spec.n, left, y);
      const nw = ctx.measureText(spec.n).width;
      ctx.font = body(17); ctx.fillText(spec.kicker, left + nw + 10 * K, y - 4 * K);
    } else { ctx.font = body(17); y += 17 * K; ctx.fillText(spec.kicker, left, y); }
    ctx.font = display(44);
    for (const l of wrap(ctx, spec.title, maxW)) { y += 46 * K; ctx.fillText(l, left, y); }
    if (spec.sub) { ctx.fillStyle = SOFT; ctx.font = body(13); y += 26 * K; ctx.fillText(spec.sub, left, y); }
    mark(left, H - 34 * K - 26 * K, CREAM);
  } else {
    // words low: built up from the bottom
    shadow(true);
    let y = H - 34 * K - 26 * K;
    mark(left, y, CREAM);
    const stats = (spec.stats ?? []).slice(0, 3);
    if (stats.length) {
      y -= 20 * K;
      let x = left;
      for (const [v, l] of stats) {
        ctx.fillStyle = SOFT; ctx.font = body(12); ctx.fillText(l, x, y);
        ctx.fillStyle = CREAM; ctx.font = display(22); ctx.fillText(v, x, y - 17 * K);
        x += Math.max(ctx.measureText(v).width, 60 * K) + 22 * K;
      }
      y -= 17 * K + 22 * K;
    } else if (spec.sub) { y -= 14 * K; ctx.fillStyle = SOFT; ctx.font = body(13); ctx.fillText(spec.sub, left, y); y -= 13 * K; }
    y -= 18 * K;
    ctx.fillStyle = CREAM; ctx.font = display(46);
    const lines = wrap(ctx, spec.title, maxW);
    for (let i = lines.length - 1; i >= 0; i--) { ctx.fillText(lines[i], left, y); y -= 46 * K; }
    ctx.font = body(17); ctx.fillText(spec.n ? `${spec.n} ${spec.kicker}` : spec.kicker, left, y + 46 * K - 44 * K);
  }
  return await new Promise<Blob | null>((ok) => cv.toBlob((b) => ok(b), "image/jpeg", 0.92));
}

const fileOf = (b: Blob) => new File([b], "rally.jpg", { type: "image/jpeg" });

/** Opens the phone's share sheet with the picture (Instagram's "Story" is in it). Where a browser can't share a file,
 *  the picture is saved instead. */
export async function shareOverlay(b: Blob): Promise<"shared" | "saved" | "failed"> {
  const f = fileOf(b);
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [f] })) {
    try { await nav.share({ files: [f] }); return "shared"; } catch (e) { if ((e as { name?: string })?.name === "AbortError") return "failed"; }
  }
  return saveOverlay(b);
}

export async function saveOverlay(b: Blob): Promise<"saved" | "failed"> {
  try {
    const url = URL.createObjectURL(b), a = document.createElement("a");
    a.href = url; a.download = "rally.jpg"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "saved";
  } catch { return "failed"; }
}
