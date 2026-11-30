// Pin kinds for the drag selector. "lost & found" is one stop with a lost/found toggle.
export type PinKind = "food" | "hang" | "need" | "alert" | "lost" | "found";

export const PIN_STOPS: { key: "food" | "hang" | "need" | "alert" | "lf"; label: string; color: keyof import("./theme").Colors; icon: string }[] = [
  { key: "food", label: "food", color: "butter", icon: "M4 11h16a8 8 0 0 1-16 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3" },
  { key: "hang", label: "hang", color: "blue", icon: "M5 8h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2" },
  { key: "need", label: "need", color: "lav", icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M19 8v6M16 11h6" },
  { key: "alert", label: "alert", color: "tan", icon: "M12 8v5M12 16.5v.5M10.3 3.9L2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" },
  { key: "lf", label: "lost & found", color: "pink", icon: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5" },
];

export const PLACEHOLDER: Record<PinKind, string> = {
  food: "what's free? · e.g. leftover pizza",
  hang: "what are you up to? · e.g. studying, come sit",
  need: "what for? · e.g. 2 more for pickup soccer",
  alert: "what should people know? · e.g. the 87 bus is detoured",
  lost: "what did you lose? · e.g. blue airpods case",
  found: "what did you find? · e.g. an RPI ID",
};

export const DEFAULT_MINUTES: Record<PinKind, number | null> = { food: 60, need: 120, hang: 120, alert: 180, lost: null, found: null };

export const RIDE_WORDS = /\b(ride|rides|drive|driving|pick me up|airport|uber|lyft|carpool)\b/i;
