import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Platform, Share, View } from "react-native";
import { Button, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

/** Your personal link: friends at other schools join their school's list through it, and the longest lists open first. */
export function BringRallySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const refs = useQuery({ queryKey: ["myReferrals"], queryFn: api.myReferrals, enabled: open, staleTime: 60_000 });
  return (
    <Sheet open={open} onClose={onClose} title="bring rally to another school" sub="send your link to friends at other schools. it puts them on their school's list, and the longest lists open first.">
      <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.pink, gap: 6 }}>
        <T size={12.5} weight="bold" color={c.pinkInk}>your link</T>
        <T size={15} weight="bold" color={c.pinkInk} asis>{refs.data ? api.inviteLink(refs.data.code).replace("https://", "") : "…"}</T>
        {refs.data && (refs.data.joined || refs.data.waiting) ? <T size={12.5} color={c.pinkInk}>{[refs.data.joined ? `${refs.data.joined} joined` : "", refs.data.waiting ? `${refs.data.waiting} waiting at their school` : ""].filter(Boolean).join(" · ")} through your link</T> : null}
      </View>
      <Button label="share to bring rally there faster" icon="share" disabled={!refs.data} onPress={async () => {
        const url = api.inviteLink(refs.data!.code);
        const msg = `get rally, the campus app for events, clubs and friends. if it's not at your school yet, this puts you on the list: ${url}`;
        try { if (Platform.OS === "web" && (navigator as any).share) await (navigator as any).share({ text: msg }); else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied"); } else await Share.share({ message: msg }); } catch { /* closed */ }
      }} />
      <Button kind="soft" label="be your school's rep" onPress={() => { onClose(); router.push("/rep" as never); }} />
      <Button kind="soft" label="look around other schools" onPress={() => { onClose(); router.push("/visit"); }} />
      <Button kind="soft" label="see every campus on rally" onPress={() => { onClose(); router.push("/schools"); }} />
    </Sheet>
  );
}
