// "Take me to what's missing": pressing post before a form is ready sends a nudge to the field that needs filling
// (the title first, then the place). That field scrolls into view, flashes like it does when the form opens, and
// takes the cursor, so the keyboard is up and you can just type.
type Field = "title" | "where";
const subs = new Map<Field, Set<() => void>>();
export const nudge = (f: Field) => { subs.get(f)?.forEach((fn) => { try { fn(); } catch { /* a field that's gone */ } }); };
export const onNudge = (f: Field, fn: () => void) => {
  if (!subs.has(f)) subs.set(f, new Set());
  subs.get(f)!.add(fn);
  return () => { subs.get(f)?.delete(fn); };
};
/** On the web, bring a field's box to the middle of its scroll area. */
export const scrollToNode = (node: unknown) => {
  const el = node as { scrollIntoView?: (o: object) => void } | null;
  try { el?.scrollIntoView?.({ behavior: "smooth", block: "center" }); } catch { /* not on the web */ }
};
