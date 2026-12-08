import { useState } from "react";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { ActionList, Sheet, useToast } from "./ui";

type Target = { type: "profile" | "event" | "post" | "task" | "pin" | "message" | "org" | "comment" | "drop" | "drawing" | "shoutout" | "album_photo"; id: string; name?: string };

/** Report reasons. Profile reports include "not their photo" and "not their real name". */
export function ReportSheet({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const toast = useToast();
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
  return (
    <Sheet open={!!target} onClose={onClose} title={target?.name ? `report ${target.name.split(" ")[0]}` : "report"} sub="they won't know it was you">
      <ActionList items={items} />
    </Sheet>
  );
}
