// A song link turned into the music service's own player, which plays inside rally (we never host audio).
// Spotify and Apple Music play a 30-second clip, or the whole song if you're signed in to them on this phone;
// YouTube and SoundCloud play all of it.
export type Music = { service: "spotify" | "apple" | "youtube" | "soundcloud"; src: string; height: number };

export const MUSIC_HINT = "a link from spotify, apple music, youtube or soundcloud";
export const isMusicLink = (u?: string | null) =>
  !!u && /^https:\/\/([a-z0-9-]+\.)?(open\.spotify\.com|spotify\.link|music\.apple\.com|youtube\.com|youtu\.be|music\.youtube\.com|soundcloud\.com|on\.soundcloud\.com)\//i.test(u.trim()) && u.trim().length <= 300;

/** An album (not a single song): what a profile shows. Spotify and Apple Music albums, YouTube Music album
 *  playlists, SoundCloud sets. */
export const isAlbumLink = (u?: string | null) => {
  const s = (u ?? "").trim();
  return isMusicLink(s) && (/open\.spotify\.com\/(intl-[a-z-]+\/)?album\//i.test(s) || (/music\.apple\.com\/.*\/album\//i.test(s) && !/[?&]i=/.test(s))
    || /music\.youtube\.com\/playlist\?list=OLAK/i.test(s) || /soundcloud\.com\/[^/]+\/sets\//i.test(s));
};

export function musicFor(link?: string | null): Music | null {
  const u = (link ?? "").trim();
  if (!isMusicLink(u)) return null;
  const sp = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|artist)\/([A-Za-z0-9]+)/i.exec(u);
  if (sp) return { service: "spotify", src: `https://open.spotify.com/embed/${sp[1]}/${sp[2]}?utm_source=generator&theme=0`, height: sp[1] === "track" || sp[1] === "episode" ? 80 : 152 };
  if (/music\.apple\.com\//i.test(u)) return { service: "apple", src: u.replace(/^https:\/\/music\.apple\.com/i, "https://embed.music.apple.com"), height: /[?&]i=/.test(u) ? 175 : 450 };
  const y = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/i.exec(u);
  if (y) return { service: "youtube", src: `https://www.youtube-nocookie.com/embed/${y[1]}?playsinline=1&rel=0`, height: 0 };   // 16:9 of the width
  if (/soundcloud\.com\//i.test(u)) return { service: "soundcloud", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u)}&color=%23c2737b&auto_play=false&visual=false&show_comments=false`, height: 120 };
  return null;   // spotify.link short links: open them instead
}
