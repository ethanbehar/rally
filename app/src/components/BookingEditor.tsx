// Editing a booking page, full screen: the person's own (app/creator.tsx) or one the rally team is making for someone
// (app/booking-edit.tsx). The same editor as a club's page.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import { BookCtx } from "@/components/OrgBlocks";
import { bookCtx, BookingBanner, bookPage, BookingTop, mediaOf, type Booking, type BookSlots } from "@/components/BookingPage";
import { PickBox } from "@/components/PickBox";
import { PageEditor } from "@/components/PageEditor";
import { Avatar, T, useToast } from "@/components/ui";
import { CREATOR_KINDS, creatorKindLabel, type CreatorKind } from "@/lib/api/creators";
import { isHelp, nameLabel, PROOF_PH, shows } from "@/lib/bookKinds";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export function BookingEditor({ title, b, handle, namePh, slots, above, right, save }: { title: string; b: Booking; handle: string; namePh?: string; slots: BookSlots; above?: ReactNode; right?: ReactNode; save: (patch: Record<string, unknown>) => Promise<unknown> }) {
  const c = useColors();
  const toast = useToast();
  const page = useMemo(() => bookPage(b), [b]);
  const [kind, setKind] = useState<CreatorKind>(b.kind);
  useEffect(() => setKind(b.kind), [b.kind]);
  return (
    <BookCtx.Provider value={bookCtx(b.kind, slots)}>
      <PageEditor title={title} right={right} above={above} org={b} page={page} onSave={async (p) => { await save({ page: p, media: mediaOf(p) }); }} name={b.name}
        avatar={<Avatar name={b.name || "?"} path={b.photo_path} size={60} />} top={<BookingTop b={b} page={page} />} banner={<BookingBanner b={b} page={page} />} sub={[creatorKindLabel(b.kind), shows(b.kind) ? null : b.price].filter(Boolean).join(" · ")}
        fields={[
          { key: "name", label: nameLabel(kind), ph: namePh ?? "your name", max: 60, on: "name" },
          { key: "proof", label: shows(kind) ? "one line about you" : "your best number", ph: PROOF_PH[kind], max: 80, on: "line" },
          ...(shows(kind) ? [] : [{ key: "price", label: "price range", ph: isHelp(kind) ? "$25 / hour" : "$150–300 / event", max: 40 }]),
          { key: "handle", label: "handle", ph: "dj.maya", max: 24, plain: true },
        ]}
        values={{ name: b.name, proof: b.proof ?? "", price: b.price ?? "", handle }}
        extra={<View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>what you do</T><PickBox options={CREATOR_KINDS} value={kind} onChange={(k) => { setKind(k); save({ kind: k }).catch((e) => { setKind(b.kind); toast(friendlyError(e)); }); }} /></View>}
        onTop={(v) => save("handle" in v ? { handle: v.handle.trim().toLowerCase().replace(/^@/, "") } : v)} onLogo={(path) => save({ photo_path: path })}
        about={b.bio ?? ""} aboutPh="your style, how you work, what makes you different" aboutMax={200} onAbout={(t) => save({ bio: t })} />
    </BookCtx.Provider>
  );
}
