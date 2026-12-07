// "take me to this org in social": set from anywhere (joining an org), picked up by the social tab whether it is
// already on screen or about to be.
let pending: string | null = null;
let listener: ((id: string) => void) | null = null;
export function openSpace(id: string) { if (listener) listener(id); else pending = id; }
export function onOpenSpace(fn: ((id: string) => void) | null) {
  listener = fn;
  if (fn && pending) { const id = pending; pending = null; fn(id); }
}
