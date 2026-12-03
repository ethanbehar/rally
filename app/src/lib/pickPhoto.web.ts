// Choose a photo and crop it, in the browser (which has no crop screen of its own): the photo sits behind a
// window of the right shape; drag to move it, pinch or use the slider to zoom, then "use photo".
import * as ImagePicker from "expo-image-picker";

export async function pickPhoto(aspect: [number, number]): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  if (r.canceled) return null;
  return crop(r.assets[0].uri, aspect[0] / aspect[1]);
}

function crop(src: string, ratio: number): Promise<string | null> {
  return new Promise((done) => {
    const dark = document.documentElement.dataset.theme === "dark";
    const W = Math.min(window.innerWidth - 32, 380), H = Math.round(W / ratio);
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(30,22,18,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;touch-action:none;font-family:Figtree_700Bold,system-ui,sans-serif";
    const frame = document.createElement("div");
    frame.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden;border-radius:${ratio === 1 ? "50%" : "18px"};background:#000;cursor:grab;box-shadow:0 0 0 2px rgba(255,253,246,.9)`;
    const img = new Image();
    img.draggable = false;
    img.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;user-select:none;-webkit-user-drag:none;max-width:none";
    frame.appendChild(img);
    const zoom = document.createElement("input");
    zoom.type = "range"; zoom.min = "1"; zoom.max = "4"; zoom.step = "0.01"; zoom.value = "1";
    zoom.setAttribute("aria-label", "Zoom");
    zoom.style.cssText = `width:${Math.min(W, 260)}px;accent-color:#c8878b`;
    const row = document.createElement("div");
    row.style.cssText = `display:flex;gap:10px;width:${W}px`;
    const mk = (label: string, solid: boolean) => { const b = document.createElement("button"); b.textContent = label; b.style.cssText = `flex:1;height:48px;border-radius:14px;border:${solid ? "0" : "1px solid rgba(255,253,246,.4)"};background:${solid ? "#fffdf6" : "transparent"};color:${solid ? "#4E4440" : "#fffdf6"};font:inherit;font-size:15px;cursor:pointer`; return b; };
    const cancel = mk("cancel", false), use = mk("use photo", true);
    row.append(cancel, use);
    const hint = document.createElement("div");
    hint.textContent = "drag to move · slide to zoom";
    hint.style.cssText = "color:rgba(255,253,246,.7);font-size:13px";
    wrap.append(hint, frame, zoom, row);
    void dark;

    let base = 1, z = 1, x = 0, y = 0;
    const place = () => {
      const s = base * z, iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      x = Math.min(0, Math.max(W - iw, x)); y = Math.min(0, Math.max(H - ih, y));
      img.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    };
    img.onload = () => {
      base = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      x = (W - img.naturalWidth * base) / 2; y = (H - img.naturalHeight * base) / 2; place();
      document.body.appendChild(wrap);
    };
    img.onerror = () => done(src);
    img.src = src;

    const setZoom = (nz: number, cx = W / 2, cy = H / 2) => {
      nz = Math.max(1, Math.min(4, nz));
      // keep the point under the fingers where it is
      const k = nz / z; x = cx - (cx - x) * k; y = cy - (cy - y) * k; z = nz; zoom.value = String(z); place();
    };
    zoom.oninput = () => setZoom(parseFloat(zoom.value));
    const pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    frame.onpointerdown = (e) => { frame.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = 0; };
    frame.onpointermove = (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { x += e.clientX - p.x; y += e.clientY - p.y; place(); }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = frame.getBoundingClientRect();
        if (pinch) setZoom(z * (d / pinch), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        pinch = d;
      }
    };
    frame.onpointerup = frame.onpointercancel = (e) => { pts.delete(e.pointerId); pinch = 0; };
    frame.onwheel = (e) => { e.preventDefault(); const r = frame.getBoundingClientRect(); setZoom(z * (e.deltaY < 0 ? 1.08 : 0.93), e.clientX - r.left, e.clientY - r.top); };

    const close = (out: string | null) => { wrap.remove(); done(out); };
    cancel.onclick = () => close(null);
    use.onclick = () => {
      const s = base * z, outW = Math.min(1400, Math.round(W / s)), scale = outW / (W / s);
      const cv = document.createElement("canvas");
      cv.width = Math.round((W / s) * scale); cv.height = Math.round((H / s) * scale);
      cv.getContext("2d")!.drawImage(img, -x / s, -y / s, W / s, H / s, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => close(b ? URL.createObjectURL(b) : src), "image/jpeg", 0.88);
    };
  });
}
