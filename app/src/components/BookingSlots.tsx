// The blocks on a booking page that fill themselves: shows, the calendar, prices and reviews. The owner sees the same
// ones while editing, with a way to add to each.
import { Image } from "expo-image";
import { router } from "expo-router";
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
export function useBookingSlots(p: Pick<CreatorPage, "shows" | "services" | "reviews" | "days" | "weekdays_open"> | null | undefined, o: { mine: boolean; /** whose page a show goes on */ owner?: string; busy: string | null; onDay: (day: string, st: DayState) => void; onService: (id: string) => void }): BookSlots {
  const c = useColors();
  if (!p) return {};
  const add = (label: string, to: string) => <AddLink label={label} to={to} />;
  const services = p.services ?? [], reviews = p.reviews ?? [], shows = p.shows ?? [];
  return {
    shows: shows.length || o.mine ? <View style={{ gap: 8 }}><ShowRows shows={shows} empty="nothing coming up" />{o.mine ? add("+ post a show", `/compose?kind=event&creator=${o.owner ?? 1}`) : null}</View> : null,
    dates: <View style={{ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}><CreatorCalendar days={p.days} weekdaysOpen={p.weekdays_open} onDay={o.onDay} busy={o.busy} /></View>,
    prices: services.length || o.mine ? (
      <View style={{ gap: 8 }}>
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
      </View>
    ) : null,
    reviews: reviews.length ? (
      <View style={{ gap: 10 }}>
        {reviews.slice(0, 8).map((r, i) => (
          <View key={i} style={{ gap: 2 }}>
            <T size={13} weight="bold" color={c.wheat} asis>{"★".repeat(r.stars)}<T size={13} color={c.muted2} asis>  {r.by}</T></T>
            {r.body ? <T size={14.5} asis style={{ lineHeight: 21 }}>{r.body}</T> : null}
          </View>
        ))}
      </View>
    ) : o.mine ? <T size={13.5} color={c.muted2}>they show up after someone books you</T> : null,
  };
}
/** what those blocks say on a page that isn't anyone's yet */
export function useDraftSlots(): BookSlots {
  const c = useColors();
  const say = (t: string) => <T size={13.5} color={c.muted2}>{t}</T>;
  return { shows: say("the shows they post"), dates: say("their calendar, once they claim the page"), prices: say("the things they offer at a set price"), reviews: say("from people who book them") };
}
