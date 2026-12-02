// Days when campus hours usually change. Shown as a heads-up on the hours sheet; nothing here is a school's official calendar.
const nth = (y: number, m: number, weekday: number, n: number) => { const d = new Date(y, m, 1); const add = (weekday - d.getDay() + 7) % 7; return new Date(y, m, 1 + add + (n - 1) * 7); };
const lastMon = (y: number, m: number) => { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export type HoursAlert = { title: string; body: string; from: Date; to: Date; now: boolean };

function list(y: number): Omit<HoursAlert, "now">[] {
  const tg = nth(y, 10, 4, 4);
  const one = (title: string, d: Date, body = "most offices are closed and dining runs reduced hours") => ({ title, body, from: d, to: d });
  return [
    one("mlk day", nth(y, 0, 1, 3)),
    one("presidents' day", nth(y, 1, 1, 3), "some offices close; dining and the library usually stay open"),
    { title: "finals", body: "the library usually stays open later. check before you plan an all-nighter", from: new Date(y, 4, 1), to: new Date(y, 4, 10) },
    one("memorial day", lastMon(y, 4)),
    one("juneteenth", new Date(y, 5, 19)),
    one("july 4th", new Date(y, 6, 4)),
    one("labor day", nth(y, 8, 1, 1)),
    one("indigenous peoples' day", nth(y, 9, 1, 2), "some offices close; classes may still meet"),
    one("veterans day", new Date(y, 10, 11), "some offices close"),
    { title: "thanksgiving break", body: "dining halls close or run limited hours, and most buildings close thursday and friday", from: plus(tg, -1), to: plus(tg, 3) },
    { title: "finals", body: "the library usually stays open later. check before you plan an all-nighter", from: new Date(y, 11, 8), to: new Date(y, 11, 17) },
    { title: "winter break", body: "dining halls close and most buildings run short hours until classes start again", from: new Date(y, 11, 18), to: new Date(y + 1, 0, 12) },
  ];
}

/** What's happening now, or within the next few days, that changes hours. */
export function hoursAlert(now = new Date()): HoursAlert | null {
  const t = day(now);
  const all = [...list(now.getFullYear() - 1), ...list(now.getFullYear())];
  for (const a of all) if (t >= day(a.from) && t <= day(a.to)) return { ...a, now: true };
  for (const a of all) { const d = (day(a.from).getTime() - t.getTime()) / 864e5; if (d > 0 && d <= 5) return { ...a, now: false }; }
  return null;
}
