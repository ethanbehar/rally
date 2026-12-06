// Hold anything someone else wrote (a comment, a daily drop answer, a post on a board or an interest page) and this
// opens: report it, or block the person who wrote it.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { ReportSheet } from "./ReportSheet";
import { ActionList, Sheet, useToast } from "./ui";

export type FlagTarget = { type: "comment" | "drop" | "post"; id: string; userId?: string | null; name?: string | null } | null;

export function FlagSheet({ target, onClose, extra }: { target: FlagTarget; onClose: () => void; /** more rows above report (reply, copy) */ extra?: { label: string; icon?: any; onPress: () => void }[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [rep, setRep] = useState<FlagTarget>(null);
  const first = target?.name ? target.name.split(" ")[0] : "them";
  return (
    <>
      <Sheet open={!!target} onClose={onClose}>
        <ActionList items={[
          ...(extra ?? []).map((x) => ({ ...x, onPress: () => { onClose(); x.onPress(); } })),
          { label: "report", icon: "flag", danger: true, onPress: () => { const t = target; onClose(); setTimeout(() => setRep(t), 220); } },
          ...(target?.userId ? [{ label: `block ${first}`, icon: "close" as const, danger: true, onPress: async () => {
            const t = target; onClose();
            try { await api.blockUser(t!.userId!); await qc.invalidateQueries(); toast(`blocked · you won't see ${first} and they can't message you`); } catch (e) { toast(friendlyError(e)); }
          } }] : []),
        ]} />
      </Sheet>
      <ReportSheet target={rep ? { type: rep.type, id: rep.id } : null} onClose={() => setRep(null)} />
    </>
  );
}
