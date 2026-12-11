import { pol } from "@/lib/frost";
// Starting a chat: search anyone at your school by name, friends first. Tap people to add them. One person opens your
// chat with them (a message request if you're not friends yet); two or more start a group, which is friends only.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "./Icon";
import { Avatar, Button, Row, T, useToast, Segmented } from "./ui";
import { useFriends, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

type P = { id: string; full_name: string; avatar_path: string | null; friend: boolean; major?: string | null; class_year?: number | null };
const first = (n: string) => n.split(" ")[0];

export function NewChat({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useFriends();
  const school = useSchool();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<P[]>([]);
  const [busy, setBusy] = useState(false);
  // two or more people: a plain group chat, or a project (a chat for getting one thing done, kept in "projects")
  const [project, setProject] = useState(false);
  const [projName, setProjName] = useState("");
  const term = q.trim().toLowerCase();
  const found = useQuery({ queryKey: ["peopleFind", term], queryFn: () => api.peopleFind(term), enabled: term.length >= 2, staleTime: 60_000 });
  const match = (n: string) => !term || n.toLowerCase().split(" ").some((w) => w.startsWith(term)) || n.toLowerCase().startsWith(term);
  const mine: P[] = (friends.data ?? []).filter((f) => match(f.full_name)).map((f) => ({ ...f, avatar_path: f.avatar_path ?? null, friend: true }));
  const others: P[] = term.length >= 2 ? (found.data ?? []).filter((p) => !p.friend) : [];
  const on = (id: string) => picked.some((p) => p.id === id);
  const toggle = (p: P) => {
    if (on(p.id)) { setPicked(picked.filter((x) => x.id !== p.id)); return; }
    // a group is friends only: someone who isn't a friend can only be messaged on their own
    if (picked.length && (!p.friend || picked.some((x) => !x.friend))) { toast(`group chats are friends only · add ${first(p.friend ? picked.find((x) => !x.friend)!.full_name : p.full_name)} as a friend first`); return; }
    setPicked([...picked, p]); setQ("");
  };
  const go = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    try {
      const t = picked.length === 1 ? await api.startDm(picked[0].id)
        : project ? await api.createProject(projName.trim(), picked.map((p) => p.id), [])
        : await api.startGroupChat(picked.map((p) => first(p.full_name)).join(", ").slice(0, 40), picked.map((p) => p.id));
      qc.invalidateQueries({ queryKey: ["threads"] });
      onDone(); router.push(`/chat/${t}` as never);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const row = (p: P) => {
    const sel = on(p.id);
    return (
      <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: sel }} onPress={() => toggle(p)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
        <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={15} weight="bold" asis lines={1}>{p.full_name}</T>
          {!p.friend ? <T size={12} color={c.muted2} asis lines={1}>{[p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p.major].filter(Boolean).join(" · ") || "at your school"}</T> : null}
        </View>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: sel ? 0 : 1.8, borderColor: c.line, backgroundColor: sel ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{sel ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
      </Pressable>
    );
  };
  const one = picked.length === 1 ? picked[0] : null;
  return (
    <View style={{ gap: 10 }}>
      {/* who it's to: the people picked so far, then the search */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, minHeight: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card }}>
        <T size={14} weight="bold" color={c.muted2}>to:</T>
        {picked.map((p) => (
          <Pressable key={p.id} accessibilityLabel={`Remove ${p.full_name}`} onPress={() => toggle(p)} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingLeft: 3, paddingRight: 9, borderRadius: rad.sm, ...pol(c, c.soft)}}>
            <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={24} /><T size={13} weight="bold" asis>{first(p.full_name)}</T><Icon name="close" size={9} color={c.muted2} stroke={2.6} />
          </Pressable>
        ))}
        <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} placeholder={picked.length ? "add someone" : "search a name"} placeholderTextColor={c.ph} autoCorrect={false} autoCapitalize="words"
          style={{ flex: 1, minWidth: 110, height: 34, fontSize: 16, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
      </View>
      {picked.length >= 2 ? (
        <View style={{ gap: 8 }}>
          <Segmented options={[["group", "group chat"], ["project", "project"]]} value={project ? "project" : "group"} onChange={(v) => setProject(v === "project")} />
          {project ? <TextInput maxFontSizeMultiplier={1.3} value={projName} onChangeText={setProjName} placeholder="what's it for? e.g. spring fest leads" placeholderTextColor={c.ph} maxLength={60}
            style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.soft, fontSize: 15, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} /> : null}
          {project ? <T size={12} color={c.muted2}>a chat for getting one thing done. it's kept in your projects folder.</T> : null}
        </View>
      ) : null}
      {picked.length ? (
        <Button label={busy ? "opening…" : one ? (one.friend ? `message ${first(one.full_name)}` : `send ${first(one.full_name)} a message request`) : project ? "start the project" : `start a group with ${picked.length}`} asis
          disabled={project && picked.length >= 2 && projName.trim().length < 2} onPress={go} />
      ) : null}
      {one && !one.friend ? <T size={12.5} color={c.muted2}>you're not friends yet, so this goes as a request. they can accept it or delete it, and you can send up to 3 messages until they do.</T> : null}
      {mine.length ? <T size={13} weight="black" color={c.muted2}>friends</T> : null}
      {mine.slice(0, term ? 20 : 60).map(row)}
      {term.length >= 2 ? (
        <>
          {others.length ? <T size={13} weight="black" color={c.muted2} asis style={{ marginTop: 4 }}>others at {school.data?.short_name ?? "your school"}</T> : null}
          {others.map(row)}
          {found.isFetched && !mine.length && !others.length ? <T size={14} color={c.muted2}>nobody here by that name</T> : null}
        </>
      ) : !mine.length && !friends.isLoading ? <T size={14} color={c.muted2}>type a name to find anyone at your school</T> : null}
    </View>
  );
}
