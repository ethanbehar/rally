import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ActionList, ModOnly, Row, Sheet, T, useCanModerate, useToast } from "./ui";

type Target = { type: "profile" | "event" | "post" | "task" | "pin" | "message" | "org" | "comment" | "drop" | "drawing" | "shoutout" | "album_photo" | "wish"; id: string; name?: string };

/** Report reasons. Profile reports include "not their photo" and "not their real name". */
export function ReportSheet({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const c = useColors();
  // a moderator doesn't report to themselves: the same spot offers removing it, marked as theirs to do
  const mod = useCanModerate() && target?.type !== "org";
  const [busy, setBusy] = useState(false);
  const send = (reason: api.ReportReason) => async () => {
    if (!target || busy) return;
    setBusy(true);
    try {
      await api.report(target.type, target.id, reason);
      toast("reported · a mod will look within a day");
      onClose();
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const profile = target?.type === "profile";
  const items = [
    ...(profile ? [
      { label: "not their photo", icon: "camera" as const, onPress: send("photo") },
      { label: "not their real name", icon: "idcard" as const, onPress: send("name") },
      { label: "not a student", icon: "people" as const, onPress: send("not_student") },
    ] : [
      { label: "spam or a scam", icon: "flag" as const, onPress: send("spam") },
      { label: "unsafe", icon: "flag" as const, onPress: send("unsafe") },
    ]),
    { label: "harassment or bullying", icon: "flag" as const, onPress: send("harassment") },
    { label: "something else", icon: "more" as const, onPress: send("other") },
  ];
  if (mod) {
    const remove = async () => {
      if (!target || busy) return;
      setBusy(true);
      try { await api.modRemove(target.type as never, target.id); qc.invalidateQueries(); toast(target.type === "profile" ? "photo taken down" : "removed"); onClose(); }
      catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
    };
    return (
      <Sheet open={!!target} onClose={onClose} title={target?.type === "profile" ? "take their photo down?" : "remove this?"} sub="it comes down for everyone. it's logged with your name.">
        <Row gap={6} style={{ marginTop: -6, marginBottom: 6 }}><ModOnly /><T size={12.5} color={c.muted2} style={{ flex: 1 }}>you're a mod here, so this removes it instead of reporting it</T></Row>
        <ActionList items={[{ label: target?.type === "profile" ? "take their photo down" : "remove it", icon: "trash" as const, danger: true, onPress: remove }]} />
        <View />
      </Sheet>
    );
  }
  return (
    <Sheet open={!!target} onClose={onClose} title={target?.name ? `report ${target.name.split(" ")[0]}` : "report"} sub="they won't know it was you">
      <ActionList items={items} />
    </Sheet>
  );
}
