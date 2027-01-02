// The blocks on a booking page that fill themselves: shows, the calendar, prices and reviews. The owner sees the same
// ones while editing, with a way to add to each.
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { mediaUrl, type BookSlots } from "@/components/BookingPage";
import { CreatorCalendar } from "@/components/CreatorCalendar";
import { Icon } from "@/components/Icon";
import { ShowRows } from "@/components/ShowRows";
import { T } from "@/components/ui";
import type { CreatorPage, DayState } from "@/lib/api/creators";
import { rad, useColors } from "@/lib/theme";

/** reads its colour where it's drawn, so it shows on a page with a dark look */
function AddLink({ label, to }: { label: string; to: string }) { const c = useColors(); return <T size={14} weight="bold" color={c.roseInk} onPress={() => router.push(to as never)}>{label}</T>; }
const inDays = (n: number, h: number) => { const d = new Date(Date.now() + n * 864e5); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const EG = {
  shows: () => [{ id: "eg1", title: "a show of yours", starts_at: inDays(5, 21), location_name: "where it is" }, { id: "eg2", title: "the one after", starts_at: inDays(12, 20), location_name: "where it is" }] as unknown as NonNullable<CreatorPage["shows"]>,
  services: [{ id: "eg1", title: "something people can book", duration_min: 60, price_cents: 4000 }] as unknown as NonNullable<CreatorPage["services"]>,
  reviews: [{ stars: 5, by: "someone you worked with", body: "what they said about you" }] as unknown as NonNullable<CreatorPage["reviews"]>,
};
const NOBODY = { shows: [], services: [], reviews: [], days: {}, weekdays_open: false } as unknown as Parameters<typeof useBookingSlots>[0];
/** colours from the page it's drawn on, not the one that made it: a card on a dark page is a dark card */
function At({ children }: { children: (c: ReturnType<typeof useColors>) => ReactNode }) { return <>{children(useColors())}</>; }
export function useBookingSlots(p: Pick<CreatorPage, "shows" | "services" | "reviews" | "days" | "weekdays_open"> | null | undefined, o: { mine: boolean; /** in the page editor: no buttons of its own, and a faded example where it's empty */ edit?: boolean; /** whose page a show goes on */ owner?: string; busy: string | null; onDay: (day: string, st: DayState) => void; onService: (id: string) => void }): BookSlots {
  if (!p) return {};
  const add = (label: string, to: string) => o.edit ? null : <AddLink label={label} to={to} />;
  const eg = !!o.edit, as = <K,>(real: K[] | null | undefined, ex: K[]) => (real?.length ? real : eg ? ex : []), services = as(p.services, EG.services), reviews = as(p.reviews, EG.reviews), shows = as(p.shows, EG.shows());
  const faint = (real: unknown[] | null | undefined, x: ReactNode) => (eg && x && !real?.length ? <View pointerEvents="none" style={{ opacity: 0.38 }}>{x}</View> : x);
  return {
    shows: shows.length || o.mine ? faint(p.shows, <View style={{ gap: 8 }}><ShowRows shows={shows} empty="nothing coming up" />{o.mine ? add("+ post a show", `/compose?kind=event&creator=${o.owner ?? 1}`) : null}</View>) : null,
    dates: <At>{(c) => <View style={{ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}><CreatorCalendar days={p.days} weekdaysOpen={p.weekdays_open} onDay={o.onDay} busy={o.busy} /></View>}</At>,
    prices: services.length || o.mine ? faint(p.services,
      <At>{(c) => <View style={{ gap: 8 }}>
        {services.map((s) => (
          <Pressable key={s.id} accessibilityRole="button" onPress={() => o.onService(s.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 })}>
            <View style={{ width: 52, height: 52, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
              {s.photo ? <Image source={{ uri: mediaUrl(s.photo) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name="clock" size={18} color={c.muted2} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}><T size={15.5} weight="bold" asis lines={1}>{s.title}</T><T size={13} color={c.muted2}>{s.duration_min} min</T></View>
            <T size={15} weight="black">{s.price_cents ? `$${(s.price_cents / 100).toFixed(s.price_cents % 100 ? 2 : 0)}` : "free"}</T>
          </Pressable>
        ))}
        {o.mine ? add("+ add one with a set price", "/compose?kind=list&what=service") : null}
      </View>}</At>
    ) : null,
    reviews: reviews.length ? faint(p.reviews,
      <At>{(c) => <View style={{ gap: 10 }}>
        {reviews.slice(0, 8).map((r, i) => (
          <View key={i} style={{ gap: 2 }}>
            <T size={13} weight="bold" color={c.wheat} asis>{"★".repeat(r.stars)}<T size={13} color={c.muted2} asis>  {r.by}</T></T>
            {r.body ? <T size={14.5} asis style={{ lineHeight: 21 }}>{r.body}</T> : null}
          </View>
        ))}
      </View>}</At>
    ) : o.mine ? <At>{(c) => <T size={13.5} color={c.muted2}>they show up after someone books you</T>}</At> : null,
  };
}
/** the same on a page that isn't anyone's yet */
export const useDraftSlots = (): BookSlots => useBookingSlots(NOBODY, { mine: true, edit: true, busy: null, onDay: () => {}, onService: () => {} });
