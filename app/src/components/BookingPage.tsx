// A booking page (a DJ, a photographer, a tutor…): a top like a club's, a few words, then blocks. The same blocks a
// club's page is built from, plus the few that only make sense for someone you book.
import { Image } from "expo-image";
import { useWindowDimensions, View } from "react-native";
import { PageTop } from "@/components/PageEditor";
import { BookCtx, OrgPageBlocks } from "@/components/OrgBlocks";
import { OrgBanner } from "@/components/OrgBanner";
import { Avatar, T } from "@/components/ui";
import type { BlockKind, OrgPage, PageSection } from "@/lib/api";
import { doesLabel, type CreatorKind, type CreatorMedia } from "@/lib/api/creators";
import { DOES, isHelp, plays, shows as showsKind } from "@/lib/bookKinds";
import { BLOCKS, metaOf, noStrip, ownClip } from "@/lib/orgBlocks";
import { publicUrl } from "@/lib/supabase";
import { VibePage } from "@/components/Vibe";
import { CoverPage, faceOf } from "@/components/Cover";
import { vibeOf } from "@/lib/vibes";
import { useColors } from "@/lib/theme";
import type { ReactNode } from "react";

export const mediaUrl = (p: string) => (/^https?:/.test(p) ? p : publicUrl("media", p) ?? p);
export type Booking = { id: string; name: string; kind: CreatorKind; photo_path: string | null; bio: string | null; price: string | null; proof?: string | null; media: CreatorMedia[]; page?: OrgPage | null; stars?: number | null };
export type BookSlots = Partial<Record<BlockKind, ReactNode>> & { /** these are a faded example, shown while it's empty */ eg?: BlockKind[]; /** nobody's page yet: its dates are kept on the page itself */ draft?: boolean };

/** A page nobody has arranged yet is laid out for them, from what they've added: their music or work first, then
 *  dates and prices. The moment they change a block it's theirs. */
export const bookPage = (b: Booking): OrgPage => {
  if (b.page?.sections) return noStrip(b.page);
  const s: PageSection[] = [];
  const put = (kind: BlockKind, more: Partial<PageSection> = {}) => s.push({ id: `start-${kind}${s.filter((x) => x.kind === kind).length || ""}`, kind, title: metaOf(kind, true).title, look: "plain", ...more });
  const audio = b.media.filter((m) => m.kind === "audio"), photos = b.media.filter((m) => m.kind === "photo"), clips = b.media.filter((m) => m.kind === "video");
  if (audio.length || plays(b.kind)) put("listen", { items: audio.map((m) => ({ a: m.label || "listen", b: m.path })) });
  if (photos.length || !isHelp(b.kind)) put("photos", { title: "", layout: "carousel", items: photos.map((m) => ({ a: "", img: m.path })) });
  for (const m of clips) put("video", { title: "", url: m.path });
  if (isHelp(b.kind)) { put("prices"); put("dates"); } else { if (!plays(b.kind)) put("goodfor", { items: [] }); else { put("played", { items: [] }); put("goodfor", { items: [] }); put("shows"); } if (!showsKind(b.kind)) { put("dates"); put("prices"); } }
  put("reviews");
  put("socials", { items: [] });
  return { ...(b.page ?? {}), sections: s };
};
/** What the talent page shows as their work, read back from the blocks (six at most). */
export const mediaOf = (p: OrgPage): CreatorMedia[] => {
  const s = p.sections ?? [];
  const photos = [...(p.banner_path ? [p.banner_path] : []), ...s.filter((x) => x.kind === "photos").flatMap((x) => (x.items ?? []).map((i) => i.img).filter(Boolean) as string[])];
  const audio = s.filter((x) => x.kind === "listen").flatMap((x) => (x.items ?? []).filter((i) => i.b)).map((i) => ({ kind: "audio" as const, path: i.b!, label: i.a }));
  const clips = s.filter((x) => x.kind === "video" && ownClip(x.url)).map((x) => ({ kind: "video" as const, path: x.url! }));
  return [...photos.slice(0, 3).map((path) => ({ kind: "photo" as const, path })), ...audio.slice(0, 2), ...clips.slice(0, 1)];
};
/** blocks that fill themselves but have nothing in them yet are left off for visitors */
const quiet = (p: OrgPage, slots: BookSlots): OrgPage => ({ ...p, sections: (p.sections ?? []).filter((s) => !(BLOCKS[s.kind]?.book && BLOCKS[s.kind].auto) || !!slots[s.kind] || !!s.items?.length) });

const firstPic = (b: Booking, page: OrgPage) => page.banner_path ?? b.media.find((m) => m.kind === "photo")?.path ?? page.sections?.find((s) => s.kind === "photos")?.items?.find((i) => i.img)?.img;
/** The picture behind the top: theirs, or the patterned one. */
export function BookingBanner({ b, page }: { b: Booking; page: OrgPage }) {
  const first = firstPic(b, page);
  return first ? <Image source={{ uri: mediaUrl(first) }} style={{ flex: 1 }} contentFit="cover" /> : <OrgBanner org={{ name: b.name, logo_path: b.photo_path }} banner={null} />;
}
export function BookingTop({ b, page, uri }: { b: Booking; page: OrgPage; /** a photo just picked */ uri?: string | null }) {
  const first = firstPic(b, page);
  return (
    <PageTop mark height={first ? 320 : 200} name={b.name || "name"} line={b.proof} sub={[doesLabel({ kind: b.kind, page }), b.stars ? `★ ${b.stars}` : null, showsKind(b.kind) ? null : b.price].filter(Boolean).join(" · ")}
      banner={<BookingBanner b={b} page={page} />}
      avatar={uri ? <Avatar name={b.name || "?"} uri={uri} size={60} /> : <Avatar name={b.name || "?"} path={b.photo_path} size={60} />} />
  );
}
export const bookCtx = (kind: CreatorKind, slots: BookSlots) => ({ slots, ideas: DOES[kind], showsOff: showsKind(kind), help: isHelp(kind) });

/** As everyone sees it. */
export function BookingPage({ b, slots = {}, actions, under, by, end }: { /** whose it is, right after the about */ by?: ReactNode; /** after everything on it */ end?: ReactNode; b: Booking; slots?: BookSlots; /** the line of buttons */ actions?: ReactNode; /** right under the top: follow, who's in it */ under?: ReactNode }) {
  const c = useColors(), { height } = useWindowDimensions();
  const page = quiet(bookPage(b), slots), look = vibeOf(page);
  const rest = <>
    {under}
    {b.bio ? <View style={{ gap: 4 }}>{look ? null : <T size={13} weight="black" color={c.muted2}>about</T>}<T size={look ? 18 : 15.5} asis style={{ lineHeight: look ? 27 : 23 }}>{b.bio}</T></View> : null}
    {by}
    <BookCtx.Provider value={bookCtx(b.kind, slots)}><OrgPageBlocks org={b} page={page} events={[]} editable={false} onSave={async () => {}} /></BookCtx.Provider>
    {end}
  </>;
  if (look) return <VibePage page={page} id={b.id}><CoverPage page={page} name={b.name || "name"} line={b.proof} photo={firstPic(b, page) ?? faceOf(b.photo_path)} logo={b.photo_path} actions={actions} tall={height}>{rest}</CoverPage></VibePage>;
  return <View style={{ gap: 18, paddingHorizontal: 16 }}><BookingTop b={b} page={page} />{actions}{rest}</View>;
}
