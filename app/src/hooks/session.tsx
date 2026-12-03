import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

type Ctx = { session: Session | null; ready: boolean };
const SessionCtx = createContext<Ctx>({ session: null, ready: false });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Ctx>({ session: null, ready: false });
  const qc = useQueryClient();
  useEffect(() => {
    let who: string | null | undefined;   // undefined until we know who's signed in
    // the sign-in kept on this phone is good enough to draw the app with. asking the auth library first means
    // waiting on the network whenever the token needs renewing, which on a bad connection left the app blank.
    // (it still renews in the background, and every request waits for that by itself.)
    try {
      if (Platform.OS === "web" && typeof localStorage !== "undefined") {
        const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x));
        const kept = k ? JSON.parse(localStorage.getItem(k) ?? "null") : null;
        if (kept?.user?.id && kept.access_token) { who = kept.user.id; setState({ session: kept as Session, ready: true }); }
      }
    } catch { /* nothing kept, or unreadable */ }
    supabase.auth.getSession().then(({ data }) => { if (who === undefined) who = data.session?.user.id ?? null; setState({ session: data.session, ready: true }); }).catch(() => {});
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, ready: true });
      // only when a different person (or nobody) is signed in: drop everything cached for the last one. the auth
      // library also says "signed in" every time the app comes back to the front, for the same person; wiping the
      // cache then is what flashed the feed back to empty cards on reopening
      const id = session?.user.id ?? null;
      if ((event === "SIGNED_OUT" || event === "SIGNED_IN") && who !== undefined && id !== who) qc.clear();
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "INITIAL_SESSION") who = id;
    });
    return () => sub.subscription.unsubscribe();
  }, [qc]);
  return <SessionCtx.Provider value={state}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);
