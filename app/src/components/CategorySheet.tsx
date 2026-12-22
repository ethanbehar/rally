import { polished, polishedInk } from "@/lib/frost";
// Holding a category header in an org (or the plain "channels" header, for officers): read everything in it, fold it,
// and for officers add a channel or a category, rename it, move it up or down, or remove it (its channels stay,
// moving up to the top group).
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import * as layout from "@/lib/channelLayout";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { HoldSheet, type HoldItem } from "./HoldSheet";
import { ReorderSheet } from "./ReorderSheet";
import { Icon } from "./Icon";
import { Avatar, Button, Field, Row, T, useToast } from "./ui";

export function CategorySheet({ org, cat, top, channels, officer, closed, onToggle, onClose, onNewProject }: {
  /** from the top "channels" menu: start a project, the kind of channel that other orgs share */
  onNewProject?: () => void;
  org: { id: string; name: string; logo_path?: string | null; color?: string } | null;
  /** the category held; null with `top` for the plain "channels" group at the top */
  cat: string | null; top?: boolean;
  channels: api.ThreadRow[];
  officer: boolean; closed?: boolean;
  onToggle?: () => void; onClose: () => void;
}) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const open = !!org && (!!cat || !!top);
  const [mode, setMode] = useState<null | "rename" | "channel" | "category">(null);
  const [text, setText] = useState("");
  const [forum, setForum] = useState(false);
  const [locked, setLocked] = useState(false);
  const [sure, setSure] = useState(false);
  const [reorder, setReorder] = useState(false);
  const reorderOrg = useRef<string | null>(null); if (org) reorderOrg.current = org.id;
  useEffect(() => { if (!open) { setMode(null); setText(""); setForum(false); setLocked(false); setSure(false); } }, [open]);
  const done = () => { qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); if (org) qc.invalidateQueries({ queryKey: ["org", org.id] }); };
  const act = (fn: () => Promise<unknown>, msg?: string) => async () => { try { await fn(); done(); if (msg) toast(msg); } catch (e) { toast(friendlyError(e)); } };
  const unread = channels.filter((t) => t.unread);
  const groups: HoldItem[][] = !org ? [] : [
    [
      ...(unread.length ? [{ label: "mark all as read", icon: "eye", onPress: act(() => Promise.all(unread.map((t) => api.markRead(t.id))), "all caught up") } as HoldItem] : []),
      ...(onToggle ? [{ label: closed ? "show its channels" : "fold it away", icon: "chevron", onPress: onToggle } as HoldItem] : []),
    ],
    ...(officer ? [[
      { label: "add a channel here", icon: "plus", keepOpen: true, onPress: () => setMode("channel") },
      ...(top ? [{ label: "add a category", icon: "folder", keepOpen: true, onPress: () => setMode("category") } as HoldItem] : []),
      ...(top && onNewProject ? [{ label: "add a project (shared with other orgs)", icon: "layers", onPress: onNewProject } as HoldItem] : []),
      { label: "reorder channels", icon: "list", onPress: () => setReorder(true) },
      ...(cat ? [
        { label: "rename category", icon: "edit", keepOpen: true, onPress: () => { setText(cat); setMode("rename"); } },
      ] as HoldItem[] : []),
    ] as HoldItem[], ...(cat ? [[
      { label: sure ? "tap again: its channels move up top" : "delete category", icon: "trash", danger: true, keepOpen: !sure, onPress: sure ? act(() => layout.removeCategory(org.id, cat), "category removed") : () => setSure(true) },
    ] as HoldItem[]] : [])] : []),
  ];
  const kind = (v: boolean, label: string, sub: string) => (
    <Pressable onPress={() => setForum(v)} style={({ pressed }) => ({ flex: 1, padding: 12, borderRadius: rad.md, borderWidth: 1.5, borderColor: forum === v ? c.ink : c.line, backgroundColor: pressed ? c.press : c.card, gap: 2 })}>
      <T size={14.5} weight="bold">{label}</T><T size={12} color={c.muted2}>{sub}</T>
    </Pressable>
  );
  return (
    <>
    <ReorderSheet orgId={reorder ? reorderOrg.current : null} open={reorder} onClose={() => setReorder(false)} />
    <HoldSheet open={open} onClose={onClose} title={top ? "channels" : cat ?? ""} sub={`${org?.name ?? ""} · ${channels.length} channel${channels.length === 1 ? "" : "s"}`}
      pic={org ? <Avatar name={org.name} path={org.logo_path} id={org.id} size={44} square bg={org.color} /> : null} groups={groups}>
      {mode === "rename" ? (
        <View style={{ gap: 10 }}>
          <Field value={text} onChangeText={setText} maxLength={30} placeholder="category name" autoFocus />
          <Button label="save" disabled={!text.trim()} onPress={act(async () => { await layout.renameCategory(org!.id, cat!, text); onClose(); }, "renamed")} />
        </View>
      ) : mode === "category" ? (
        <View style={{ gap: 10 }}>
          <Field value={text} onChangeText={setText} maxLength={30} placeholder="e.g. trips, committees, fun" autoFocus />
          <T size={12.5} color={c.muted2}>then hold any channel and pick "move to a category" to put it in</T>
          <Button label="add category" disabled={!text.trim()} onPress={act(async () => { await layout.addCategory(org!.id, text); onClose(); }, "category added")} />
        </View>
      ) : mode === "channel" ? (
        <View style={{ gap: 10 }}>
          <Field value={text} onChangeText={(v) => setText(v.toLowerCase().replace(/\s{2,}/g, " "))} maxLength={24} placeholder="channel name" autoFocus />
          <Row gap={8}>{kind(false, "# chat", "one running conversation")}{kind(true, "threads", "a topic each: rides, gear")}</Row>
          <Pressable onPress={() => setLocked(!locked)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, ...(locked ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{locked ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
            <T size={14.5}>officers only</T>
          </Pressable>
          <Button label="add channel" disabled={text.trim().length < 2} onPress={act(async () => { await api.createChannelIn(org!.id, text.trim(), locked, cat, forum); onClose(); }, "channel added")} />
        </View>
      ) : null}
    </HoldSheet>
    </>
  );
}
