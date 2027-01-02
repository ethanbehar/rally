// Photos waiting to go into an album. The queue lives outside any screen, so you can add fifty, leave the page and
// keep using the app while they go up one at a time. Screens subscribe to show a progress bar.
import { useSyncExternalStore } from "react";
import * as api from "@/lib/api";
import { uploadImage } from "@/lib/supabase";

export type QueueState = { albumId: string | null; total: number; done: number; failed: number; running: boolean };
let state: QueueState = { albumId: null, total: 0, done: 0, failed: 0, running: false };
const waiting: { albumId: string; threadId: string; uri: string }[] = [];
const subs = new Set<() => void>();
const set = (s: Partial<QueueState>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
let onDone: ((albumId: string) => void) | null = null;
/** called after each photo lands, so open screens can refresh */
export const onAlbumPhoto = (f: ((albumId: string) => void) | null) => { onDone = f; };

async function run() {
  if (state.running) return;
  set({ running: true });
  const went = new Map<string, number>();
  while (waiting.length) {
    const job = waiting.shift()!;
    set({ albumId: job.albumId });
    try { const path = await uploadImage("chat", job.uri, job.threadId); await api.addChatAlbumPhoto(job.albumId, path); set({ done: state.done + 1 }); went.set(job.albumId, (went.get(job.albumId) ?? 0) + 1); onDone?.(job.albumId); }
    catch { set({ failed: state.failed + 1 }); }
  }
  for (const [a, n] of went) void api.albumSaid(a, n).catch(() => {});
  set({ running: false });
  // leave the finished bar up for a moment, then clear it
  setTimeout(() => { if (!state.running) set({ albumId: null, total: 0, done: 0, failed: 0 }); }, 2500);
}
export function queueAlbumPhotos(albumId: string, threadId: string, uris: string[]) {
  for (const uri of uris) waiting.push({ albumId, threadId, uri });
  set({ total: (state.running || state.total ? state.total : 0) + uris.length, ...(state.running ? null : { done: 0, failed: 0 }) });
  run();
}
export const useAlbumQueue = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
