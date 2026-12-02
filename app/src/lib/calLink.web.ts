// Browsers can't read or write the phone's calendar; the store app can.
import type * as api from "./api";
export const canLinkCalendar = false;
export const calendarLinked = async () => false;
export async function syncOut(_items: api.WeekItem[]) { /* app only */ }
export async function importBusy(): Promise<number> { return 0; }
export async function linkCalendar(): Promise<boolean> { return false; }
export async function unlinkCalendar() { /* app only */ }
