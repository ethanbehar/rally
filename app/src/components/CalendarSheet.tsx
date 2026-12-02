import { Linking, Platform } from "react-native";
import { ActionList, Sheet, useToast } from "./ui";

export type CalEvent = { id: string; title: string; starts_at: string; ends_at?: string | null; location_name?: string | null };

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const span = (e: CalEvent) => { const st = new Date(e.starts_at); return [st, e.ends_at ? new Date(e.ends_at) : new Date(st.getTime() + 3600e3)] as const; };
const link = (e: CalEvent) => `https://${process.env.EXPO_PUBLIC_DOMAIN}/e/${(e as any).share_code ?? e.id}`;
const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");

/** A one-event calendar file. Apple Calendar (and most others) open this with an "add" prompt. */
export function ics(e: CalEvent) {
  const [st, en] = span(e);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Rally//EN", "BEGIN:VEVENT", `UID:${e.id}@rallyu.app`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(en)}`,
    `SUMMARY:${esc(e.title)}`, e.location_name ? `LOCATION:${esc(e.location_name)}` : "", `URL:${link(e)}`, "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
}

/** Pick which calendar an event goes to, like the prototype's add-to-calendar sheet. */
export function CalendarSheet({ event, onClose }: { event: CalEvent | null; onClose: () => void }) {
  const toast = useToast();
  const go = (fn: (e: CalEvent) => void) => () => { const e = event!; onClose(); try { fn(e); } catch { toast("couldn't open your calendar"); } };
  const q = (e: CalEvent) => { const [st, en] = span(e); return { st, en, t: encodeURIComponent(e.title), l: encodeURIComponent(e.location_name ?? ""), d: encodeURIComponent(link(e)) }; };
  return (
    <Sheet open={!!event} onClose={onClose} title="add to calendar">
      <ActionList items={[
        { label: "apple calendar", icon: "cal", onPress: go((e) => {
          const data = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics(e));
          if (Platform.OS === "web") { const a = document.createElement("a"); a.href = data; a.download = "rally-event.ics"; document.body.appendChild(a); a.click(); a.remove(); } else Linking.openURL(data);
        }) },
        { label: "google calendar", icon: "cal", onPress: go((e) => { const x = q(e); Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${x.t}&dates=${stamp(x.st)}/${stamp(x.en)}&location=${x.l}&details=${x.d}`); }) },
        { label: "outlook", icon: "cal", onPress: go((e) => { const x = q(e); Linking.openURL(`https://outlook.office.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=${x.t}&startdt=${x.st.toISOString()}&enddt=${x.en.toISOString()}&location=${x.l}&body=${x.d}`); }) },
      ]} />
    </Sheet>
  );
}
