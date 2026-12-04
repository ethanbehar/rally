// New board posts since you last opened each org's board: the count on the board line inside an org, the small
// bar on the org in social's side strip, and the "N new" in an org's channels.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useMe, useMyOrgs } from "@/hooks/data";
import * as api from "@/lib/api";

const KEY = (orgId: string) => "rally.boardSeen." + orgId;
const subs = new Set<() => void>();

export async function markBoardSeen(orgId: string) {
  try { await AsyncStorage.setItem(KEY(orgId), new Date().toISOString()); } catch {}
  subs.forEach((f) => f());
}

export function useBoardNew() {
  const orgs = useMyOrgs();
  const me = useMe();
  const ids = ((orgs.data ?? []) as any[]).map((m) => m.org?.id).filter(Boolean) as string[];
  const q = useQuery({ queryKey: ["boardTimes", ids.join(",")], queryFn: () => api.boardTimes(ids), enabled: ids.length > 0, staleTime: 60_000 });
  const [seen, setSeen] = useState<Record<string, string>>({});
  useEffect(() => {
    const load = () => AsyncStorage.multiGet(ids.map(KEY)).then((rows) => setSeen(Object.fromEntries(rows.map(([k, v]) => [k.replace("rally.boardSeen.", ""), v ?? ""])))).catch(() => {});
    load(); subs.add(load);
    return () => { subs.delete(load); };
  }, [ids.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  // your own posts never count as new to you
  return (orgId: string) => (q.data ?? []).filter((p) => p.org_id === orgId && p.author_id !== me.data?.id && (!seen[orgId] || p.created_at > seen[orgId])).length;
}
