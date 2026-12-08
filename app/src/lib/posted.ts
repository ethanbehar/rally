// "Something was just posted": the composer says so, and whoever cares (the goose taking off) hears it.
const subs = new Set<() => void>();
export const announcePosted = () => { subs.forEach((f) => { try { f(); } catch { /* one listener failing shouldn't stop a post */ } }); };
export const onPosted = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
