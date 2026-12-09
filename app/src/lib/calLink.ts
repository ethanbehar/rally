// Link the phone's calendar (which already holds Google, iCloud and Outlook calendars set up on the phone):
// rally events you save or are going to are added to a "Rally" calendar, and the next week's busy times
// are read in as busy blocks. Only the times are sent, never the names of your calendar events.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Calendar from "expo-calendar";
import { Platform } from "react-native";
import * as api from "./api";
import { supabase } from "./supabase";

export const canLinkCalendar = true;
const FLAG = "rally.calLink", MAP = "rally.calMap", MARK = "from calendar";

export const calendarLinked = async () => (await AsyncStorage.getItem(FLAG)) === "1";

async function rallyCalendar(): Promise<string> {
  const all = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const have = all.find((c) => /^rally$/i.test(c.title) && c.allowsModifications);
  if (have) return have.id;
  const def = Platform.OS === "ios" ? await Calendar.getDefaultCalendarAsync() : null;
  return Calendar.createCalendarAsync({
    title: "rally", name: "rally", color: "#C2737B", entityType: Calendar.EntityTypes.EVENT,
    ...(def ? { sourceId: def.source.id, source: def.source } : { source: { isLocalAccount: true, name: "rally", type: "LOCAL" } as Calendar.Source }),
    ownerAccount: "personal", accessLevel: Calendar.CalendarAccessLevel.OWNER,
  });
}

/** Put my week into the phone's calendar and take out anything I no longer have saved. */
export async function syncOut(items: api.WeekItem[]) {
  if (!(await calendarLinked())) return;
  const { status } = await Calendar.getCalendarPermissionsAsync();
  if (status !== "granted") return;
  const cal = await rallyCalendar();
  const map: Record<string, string> = JSON.parse((await AsyncStorage.getItem(MAP)) ?? "{}");
  const keep = new Set(items.map((i) => i.key));
  for (const k of Object.keys(map)) if (!keep.has(k)) { await Calendar.deleteEventAsync(map[k]).catch(() => {}); delete map[k]; }
  for (const i of items) {
    if (map[i.key]) continue;
    const st = new Date(i.at);
    map[i.key] = await Calendar.createEventAsync(cal, {
      title: i.title, startDate: st, endDate: new Date(st.getTime() + 60 * 60_000), location: i.where ?? undefined,
      notes: i.kind === "task" ? "a side task on rally" : "from rally", alarms: [{ relativeOffset: -30 }],
    });
  }
  await AsyncStorage.setItem(MAP, JSON.stringify(map));
}

/** Read the next seven days from the phone's calendars and save just the times as busy blocks. */
export async function importBusy(): Promise<number> {
  const cals = (await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)).filter((c) => !/^rally$/i.test(c.title));
  if (!cals.length) return 0;
  const from = new Date(), to = new Date(from.getTime() + 7 * 86_400_000);
  const evs = await Calendar.getEventsAsync(cals.map((c) => c.id), from, to);
  const seen = new Set<string>();
  const rows: { title: string; location: string; days: number[]; start_min: number; end_min: number; busy: boolean }[] = [];
  for (const e of evs) {
    if (e.allDay) continue;
    const s = new Date(e.startDate), en = new Date(e.endDate);
    const start_min = s.getHours() * 60 + s.getMinutes();
    const end_min = s.toDateString() === en.toDateString() ? en.getHours() * 60 + en.getMinutes() : 1440;
    if (end_min <= start_min) continue;
    const k = `${s.getDay()}-${start_min}-${end_min}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({ title: "busy", location: MARK, days: [s.getDay()], start_min, end_min, busy: true });
  }
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return 0;
  await supabase.from("class_blocks").delete().eq("user_id", u.user.id).eq("location", MARK);
  if (rows.length) await supabase.from("class_blocks").insert(rows.slice(0, 80));
  return rows.length;
}

/** Ask for the calendar and turn the link on. False when the person says no. */
export async function linkCalendar(): Promise<boolean> {
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== "granted") return false;
  await AsyncStorage.setItem(FLAG, "1");
  return true;
}

/** Turn the link off and take back what it added, on the phone and in rally. */
export async function unlinkCalendar() {
  await AsyncStorage.multiRemove([FLAG, MAP]);
  try {
    const all = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const mine = all.find((c) => /^rally$/i.test(c.title) && c.allowsModifications);
    if (mine) await Calendar.deleteCalendarAsync(mine.id);
  } catch { /* the calendar is already gone */ }
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await supabase.from("class_blocks").delete().eq("user_id", u.user.id).eq("location", MARK);
}
