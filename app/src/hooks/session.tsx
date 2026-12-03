import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

type Ctx = { session: Session | null; ready: boolean };
const SessionCtx = createContext<Ctx>({ session: null, ready: false });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Ctx>({ session: null, ready: false });
  const qc = useQueryClient();
  useEffect(() => {
    let who: string | null | undefined;   // undefined until we know who's signed in
    supabase.auth.getSession().then(({ data }) => { if (who === undefined) who = data.session?.user.id ?? null; setState({ session: data.session, ready: true }); });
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
