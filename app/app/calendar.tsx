// Your calendar, the whole screen (Dec 12): the month with every day you have something on filled in, the "next" jump,
// and everything that month listed under it. Opened from the calendar on your page, from home's "coming up" card, and
// from a multi-date post (?day=yyyy-mm-dd opens on that day).
import { useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { MonthCal } from "@/components/MonthCal";
import { Empty, Loading, Screen } from "@/components/ui";
import { useQuery } from "@tanstack/react-query";
import { useMyWeek } from "@/hooks/data";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

const hrefOf = (i: api.WeekItem) => i.kind === "task" ? `/task/${i.id}` : i.kind === "plan" ? `/plan/${i.id}` : i.kind === "hours" ? `/org/${i.id}` : `/event/${i.id}`;

export default function Calendar() {
  const c = useColors();
  const { day, event } = useLocalSearchParams<{ day?: string; event?: string }>();
  const week = useMyWeek();
  // from a multi-date post: that event's dates on the big calendar, each one opening as its own event
  const ev = useQuery({ queryKey: ["event", event], queryFn: () => api.event(event!), enabled: !!event });
  // the same things home's little month has dots for: yours, your clubs' weekly hours, and what's on around campus
  const campus = useQuery({ queryKey: ["upcomingLite"], queryFn: api.upcomingLite, staleTime: 300_000, enabled: !event });
  const mine = (week.data ?? []) as api.WeekItem[], have = new Set(mine.map((i) => i.id));
  const items = [...mine, ...((campus.data ?? []) as { id: string; title: string; starts_at: string; cover_path: string | null }[]).filter((e) => !have.has(e.id)).map((e) => ({ key: "c" + e.id, kind: "event" as const, id: e.id, title: e.title, at: e.starts_at, where: null, cover: e.cover_path }))];
  if (event) {
    const e = ev.data;
    const dates = e ? api.sortedDates(e).filter((d) => api.dateShown(d)) : [];
    return (
      <Screen title={e?.title ?? "dates"}>
        {ev.isLoading ? <Loading /> : (
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            <MonthCal big startDay={day} accent={c.oxblood} events={dates.map((d) => ({ id: d.id, title: d.title || e!.title, starts_at: d.starts_at, location_name: (d as any).location_name ?? e!.location_name, cover_path: d.cover_path ?? e!.cover_path, href: `/event/${e!.id}?date=${d.id}` }))} />
          </ScrollView>
        )}
      </Screen>
    );
  }
  return (
    <Screen title="your calendar">
      {week.isLoading ? <Loading /> : !items.length ? <Empty title="nothing on your calendar yet" sub="events, plans and tasks show up here" /> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={{ marginTop: 4 }}>
            <MonthCal big startDay={day} accent={c.denim}
              events={items.map((i) => ({ id: i.key, title: i.title, starts_at: i.at, location_name: i.where, cover_path: i.cover, href: hrefOf(i) ?? undefined }))} />
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
