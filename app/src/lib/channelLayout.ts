// Rearranging an org's channels and categories. Each change reads the current layout, makes the one move, and saves
// the whole thing back in one go (categories in order, then every channel's category and place), so two officers
// moving things at once can't leave a channel half-moved.
import * as api from "@/lib/api";

type Chan = Awaited<ReturnType<typeof api.channelLayout>>["chans"][number];
type Layout = { cats: string[]; groups: Map<string | null, Chan[]> };

async function load(orgId: string): Promise<Layout> {
  const { cats, chans } = await api.channelLayout(orgId);
  const all = [...cats];
  for (const ch of chans) if (ch.category && !all.includes(ch.category)) all.push(ch.category);
  const groups = new Map<string | null, Chan[]>([[null, []], ...all.map((k) => [k, []] as [string, Chan[]])]);
  for (const ch of chans) groups.get(ch.category ?? null)!.push(ch);
  return { cats: all, groups };
}
async function save(orgId: string, l: Layout) {
  const ids: string[] = [], of: (string | null)[] = [];
  for (const k of [null, ...l.cats]) for (const ch of l.groups.get(k) ?? []) { ids.push(ch.id); of.push(k); }
  await api.setChannelLayout(orgId, l.cats, ids, of);
}
const find = (l: Layout, id: string) => { for (const [k, list] of l.groups) { const i = list.findIndex((x) => x.id === id); if (i >= 0) return { k, list, i }; } return null; };

/** A channel up or down within its category. */
export async function nudgeChannel(orgId: string, id: string, by: -1 | 1) {
  const l = await load(orgId); const at = find(l, id); if (!at) return;
  const j = at.i + by; if (j < 0 || j >= at.list.length) return;
  [at.list[at.i], at.list[j]] = [at.list[j], at.list[at.i]];
  await save(orgId, l);
}
/** A channel into another category (at the end of it); null is the top group with no header. */
export async function moveChannel(orgId: string, id: string, to: string | null) {
  const l = await load(orgId); const at = find(l, id); if (!at) return;
  const [ch] = at.list.splice(at.i, 1);
  if (to && !l.groups.has(to)) { l.cats.push(to); l.groups.set(to, []); }
  l.groups.get(to)!.push(ch);
  await save(orgId, l);
}
export async function addCategory(orgId: string, name: string) {
  const l = await load(orgId); const n = name.trim().toLowerCase();
  if (!n || l.cats.includes(n)) return;
  l.cats.push(n); l.groups.set(n, []);
  await save(orgId, l);
}
export async function renameCategory(orgId: string, from: string, to: string) {
  const l = await load(orgId); const n = to.trim().toLowerCase();
  if (!n || n === from) return;
  if (l.cats.includes(n)) throw new Error("there's already a category with that name");
  l.cats = l.cats.map((k) => (k === from ? n : k));
  l.groups.set(n, l.groups.get(from) ?? []); l.groups.delete(from);
  await save(orgId, l);
}
/** The category goes; its channels stay, moving up into the top group. */
export async function removeCategory(orgId: string, name: string) {
  const l = await load(orgId);
  l.groups.get(null)!.push(...(l.groups.get(name) ?? []));
  l.groups.delete(name); l.cats = l.cats.filter((k) => k !== name);
  await save(orgId, l);
}
export async function nudgeCategory(orgId: string, name: string, by: -1 | 1) {
  const l = await load(orgId); const i = l.cats.indexOf(name), j = i + by;
  if (i < 0 || j < 0 || j >= l.cats.length) return;
  [l.cats[i], l.cats[j]] = [l.cats[j], l.cats[i]];
  await save(orgId, l);
}
