// A link people already have, and how to show it inside a card: Google's docs, sheets, slides, forms, drive and calendars, Figma, Canva,
// Airtable, videos and music. Anything else stays a link. Only these addresses are ever put in a frame.
import { playerFor, trackPlayer } from "@/lib/orgBlocks";

export type Embed = { src: string; /** what it is */ name: string; /** how tall it likes to be */ h: number };
export const https = (v: string) => { const s = v.trim(); if (!s) return ""; if (/^mailto:/i.test(s)) return s; if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return `mailto:${s}`; const u = /^https?:\/\//i.test(s) ? s.replace(/^http:/i, "https:") : `https://${s}`; try { const h = new URL(u).hostname; return h.includes(".") ? u : ""; } catch { return ""; } };
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
export function embedFor(v?: string | null): Embed | null {
  const u = https(v ?? ""); if (!u || u.startsWith("mailto:")) return null; const x = new URL(u), h = x.hostname, p = x.pathname;
  if (h === "docs.google.com") {
    const d = /^\/(?:a\/[^/]+\/)?(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/(e\/)?([\w-]{10,})/.exec(p);
    if (d) { const base = `https://docs.google.com/${d[1]}/d/${d[2] ?? ""}${d[3]}`; if (d[2]) return { src: `${base}/${d[1] === "presentation" ? "embed" : d[1] === "document" ? "pub?embedded=true" : "pubhtml?widget=true&headers=false"}`, name: "google", h: 420 };
      return d[1] === "presentation" ? { src: `${base}/embed`, name: "google slides", h: 260 } : { src: `${base}/preview`, name: d[1] === "document" ? "google doc" : "google sheet", h: 420 }; }
    const f = /^\/forms\/(?:u\/\d+\/)?d\/(e\/)?([\w-]{10,})/.exec(p); if (f) return { src: `https://docs.google.com/forms/d/${f[1] ?? ""}${f[2]}/viewform?embedded=true`, name: "google form", h: 560 };
  }
  if (h === "drive.google.com") {
    const d = /\/folders\/([\w-]{10,})/.exec(p); if (d) return { src: `https://drive.google.com/embeddedfolderview?id=${d[1]}#list`, name: "drive folder", h: 320 };
    const f = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/.exec(p); if (f) return { src: `https://drive.google.com/file/d/${f[1]}/preview`, name: "drive", h: 420 };
  }
  if (h === "calendar.google.com") {
    let id = x.searchParams.get("src") ?? x.searchParams.get("cid") ?? ""; if (id && !id.includes("@")) { try { id = atob(id.replace(/-/g, "+").replace(/_/g, "/")); } catch { id = ""; } }
    if (id.includes("@")) return { src: `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(id)}&mode=AGENDA&showTitle=0&showPrint=0&showTabs=0&showCalendars=0&ctz=America%2FNew_York`, name: "google calendar", h: 380 };
  }
  if (/(^|\.)figma\.com$/.test(h) && /^\/(file|design|proto|board|slides|deck)\//.test(p)) return { src: `https://www.figma.com/embed?embed_host=rally&url=${encodeURIComponent(u)}`, name: "figma", h: 380 };
  if (/(^|\.)canva\.com$/.test(h)) { const d = /^\/design\/([\w-]+)\/([\w-]+)?/.exec(p); if (d) return { src: `https://www.canva.com/design/${d[1]}/${d[2] && !/^(view|edit)$/.test(d[2]) ? d[2] + "/" : ""}view?embed`, name: "canva", h: 300 }; }
  if (h === "airtable.com") { const d = /^\/(?:embed\/)?((?:app\w+\/)?shr\w+)/.exec(p); if (d) return { src: `https://airtable.com/embed/${d[1]}`, name: "airtable", h: 460 }; }
  const t = trackPlayer(u); if (t) return { src: t.src, name: /youtu/.test(h) ? "youtube" : "music", h: t.height };
  const m = playerFor(u); if (m) return { src: m.replace(/([?&])autoplay=1&?/, "$1").replace(/[?&]$/, ""), name: "video", h: /tiktok|instagram/.test(h) ? 560 : 210 };
  return null;
}
