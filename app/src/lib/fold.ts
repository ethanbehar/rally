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

/** Does `text` contain what was typed? Every word typed has to appear somewhere in it ("and" and "the" don't count). */
export function found(text: string | null | undefined, q: string): boolean {
  const t = fold(text), want = fold(q);
  if (!want) return true;
  if (t.includes(want)) return true;
  const words = want.split(" ").filter((w) => w !== "and" && w !== "the");
  return words.length > 0 && words.every((w) => t.includes(w));
}
