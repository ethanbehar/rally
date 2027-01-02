// Editing a booking page, full screen: the person's own (app/creator.tsx) or one the rally team is making for someone
// (app/booking-edit.tsx). The same editor as a club's page.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { BookCtx } from "@/components/OrgBlocks";
import { bookCtx, BookingBanner, bookPage, BookingTop, mediaOf, type Booking, type BookSlots } from "@/components/BookingPage";
import { PickBox } from "@/components/PickBox";
import { PageEditor } from "@/components/PageEditor";
import { Avatar, T, useToast } from "@/components/ui";
import { creatorKindLabel, type CreatorKind } from "@/lib/api/creators";
import { isHelp, nameLabel, PROOF_PH, shows, HELP_KINDS, MAKER_KINDS } from "@/lib/bookKinds";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export function BookingEditor({ title, b, handle, namePh, slots, adds, above, save, draft, onSee, onShare, shareLabel }: { shareLabel?: string; /** whose draft it is: a creator's own page, or one the team is making */ draft: "creator" | "booking"; onSee?: () => void; onShare?: () => void; title: string; b: Booking; handle: string; namePh?: string; slots: BookSlots; /** where more of what fills a block is made: its button and page */ adds?: Record<string, [string, string]>; above?: ReactNode; save: (patch: Record<string, unknown>) => Promise<unknown> }) {
  const c = useColors();
  const toast = useToast();
  const page = useMemo(() => bookPage(b), [b]);
  const [kind, setKind] = useState<CreatorKind>(b.kind);
  useEffect(() => setKind(b.kind), [b.kind]);
  const [does, setDoes] = useState(b.page?.does ?? ""), doesRef = useRef(does); doesRef.current = does;   // in their own words, when it isn't one of ours
  return (
    <BookCtx.Provider value={{ ...bookCtx(b.kind, slots), adds }}>
      <PageEditor shareLabel={shareLabel} acts={adds ? Object.fromEntries(Object.entries(adds).map(([k, [label, to]]) => [k, [label, () => router.push(to as never)]])) : undefined} face={b.photo_path} kind={draft} onSee={onSee} onShare={onShare} title={title} above={above} org={b} page={page} onSave={async (p) => { const q = { ...p, does: doesRef.current || undefined }; await save({ page: q, media: mediaOf(q) }); }} name={b.name}
        avatar={<Avatar name={b.name || "?"} path={b.photo_path} size={60} />} top={(x) => <BookingTop b={{ ...b, name: x.values.name, proof: x.values.proof, price: x.values.price }} page={x.page} />} banner={(x) => <BookingBanner b={b} page={x.page} />} sub={[does || creatorKindLabel(b.kind), shows(b.kind) ? null : b.price].filter(Boolean).join(" · ")}
        fields={[
          { key: "name", label: nameLabel(kind), ph: namePh ?? "your name", max: 60, on: "name" },
          { key: "proof", label: shows(kind) ? "one line about you" : "your best number", ph: PROOF_PH[kind], max: 80, on: "line" },
          ...(shows(kind) ? [] : [{ key: "price", label: "price range", ph: isHelp(kind) ? "$25 / hour" : "$150–300 / event", max: 40 }]),
          { key: "handle", label: "handle", ph: "dj.maya", max: 24, plain: true },
        ]}
        values={{ name: b.name, proof: b.proof ?? "", price: b.price ?? "", handle }}
        extra={<View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>what you do</T><PickBox options={isHelp(b.kind) ? HELP_KINDS : MAKER_KINDS} value={kind} own={does} placeholder="dj, ceramics, anything" onChange={(k) => { setKind(k); setDoes(""); save({ kind: k, page: { ...page, does: undefined } }).catch((e) => { setKind(b.kind); toast(friendlyError(e)); }); }} onOwn={(t) => { const k: CreatorKind = isHelp(b.kind) ? b.kind : "other"; setKind(k); setDoes(t); save({ kind: k, page: { ...page, does: t } }).catch((e) => { setKind(b.kind); setDoes(b.page?.does ?? ""); toast(friendlyError(e)); }); }} /></View>}
        onTop={(v) => save("handle" in v ? { ...v, handle: v.handle.trim().toLowerCase().replace(/^@/, "") } : v)} onLogo={(path) => save({ photo_path: path })}
        about={b.bio ?? ""} aboutPh="your style, how you work, what makes you different" aboutMax={200} onAbout={(t) => save({ bio: t })} />
    </BookCtx.Provider>
  );
}
