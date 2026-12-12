import { QueryClient } from "@tanstack/react-query";

/** The app's one query cache. Lives here (not in the root layout) so api.ts can show a change the moment you make it
 *  and roll it back if the server says no. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, gcTime: 24 * 3600_000, retry: 1, refetchOnWindowFocus: false } } });

/** Apply `fn` to every cached query whose key starts with `key`; returns an undo. */
export function patchCache<T>(key: unknown[], fn: (old: T) => T): () => void {
  const snaps = queryClient.getQueriesData<T>({ queryKey: key });
  for (const [k, v] of snaps) if (v !== undefined) queryClient.setQueryData<T>(k, fn(v));
  return () => { for (const [k, v] of snaps) queryClient.setQueryData(k, v); };
}
