// Several photos and clips at once, in the browser. The picker we use elsewhere waits for every video to load before it
// gives anything back, so one clip the browser is slow to open (or can't) left the whole pick hanging. This hands the
// files straight over.
export type PickedMedia = { uri: string; video: boolean; mime: string | null };
export function pickMedia(limit: number, only?: "video"): Promise<PickedMedia[]> {
  return new Promise((done) => {
    const input = document.createElement("input");
    input.type = "file"; input.multiple = limit > 1; input.accept = only ? "video/*" : "image/*,video/*"; input.style.display = "none";
    const end = (l: PickedMedia[]) => { input.remove(); done(l); };
    input.addEventListener("change", () => end(Array.from(input.files ?? []).slice(0, limit).map((f) => ({ uri: URL.createObjectURL(f), video: /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name), mime: f.type || null }))));
    input.addEventListener("cancel", () => end([]));
    document.body.appendChild(input);
    input.click();
  });
}
