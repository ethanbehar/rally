// Search shouldn't care how something was typed. "arts and crafts" finds "Arts & Crafts", "womens rugby" finds
// "Women's Rugby", "cafe" finds "Café", and the words can come in any order ("club chess" finds "Chess Club").

/** A name boiled down for comparing: lowercase, no accents, "&" and "+" read as "and", no punctuation. */
export function fold(s?: string | null): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[&+]/g, " and ")
    .replace(/['’`.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const SMALL = new Set(["of", "and", "the", "at", "for", "in", "a", "an"]);
/** first letters, with and without the small words: "Society of Women Engineers" → ["sowe", "swe"] */
const initialsOf = (t: string) => { const w = t.split(" "); return [w.map((x) => x[0]).join(""), w.filter((x) => !SMALL.has(x)).map((x) => x[0]).join("")]; };

/** Does `text` contain what was typed? Every word typed has to appear somewhere in it ("and" and "the" don't count, nor does
 *  a plural), or what was typed is its initials: "asa" finds African Students Association. (club_hit in the database is the
 *  same idea.) */
export function found(text: string | null | undefined, q: string): boolean {
  const t = fold(text), want = fold(q);
  if (!want) return true;
  if (t.includes(want)) return true;
  const words = want.split(" ").filter((w) => w !== "and" && w !== "the");
  if (words.length > 0 && words.every((w) => t.includes(w.length > 3 ? w.replace(/s$/, "") : w))) return true;
  if (!t) return false;
  if (!want.includes(" ")) return want.length >= 2 && initialsOf(t).some((i) => i === want || (want.length >= 3 && i.startsWith(want)));
  // and the other way: the full name typed for a club listed by its initials (SWE)
  return words.length >= 3 && t.split(" ").some((w) => w.length >= 3 && initialsOf(want).includes(w));
}
