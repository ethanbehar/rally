// A share overlay: your photo with one line about what you did and a tiny duck, sized for a story. The drawing is done
// in the browser (overlay.web.ts); the app runs as a web app on the home screen. This is the fallback for a native build.
import type { OverlayLook, OverlaySpec } from "./overlayTypes";
export { LOOKS, type OverlayLook, type OverlaySpec } from "./overlayTypes";

export async function renderOverlay(_photo: string, _look: OverlayLook, _spec: OverlaySpec): Promise<Blob | null> { return null; }
export async function shareOverlay(_b: Blob): Promise<"shared" | "saved" | "failed"> { return "failed"; }
export async function saveOverlay(_b: Blob): Promise<"saved" | "failed"> { return "failed"; }
