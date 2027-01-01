// Social on a computer: the chat (or an org's board) you picked, open beside the list, and on a big enough window who's
// in it down the right side. The chat is the same page a phone opens, drawn without its back arrow.
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import ChatPage from "../../app/chat/[id]";
import BoardPage from "../../app/board/[id]";
import { isSpaceKey } from "@/components/SpacePane";
import { Avatar, Button, Logo, Row, T } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import { PeekCtx } from "@/lib/peek";
import { rad, useColors } from "@/lib/theme";

type Person = { id: string; full_name: string; avatar_path: string | null; title?: string | null };

export function ChatBeside({ space, id, people, onNew, ready }: { onNew: () => void; /** your chats have loaded, so "none" really means none */ ready: boolean; space: string | null; id: string | null; people?: Person[] }) {
  const c = useColors();
  const room = useWindowDimensions().width >= 1240;
  const board = id === "board" && !!space, shown = board ? space! : id ?? "";
  // one steady object per chat: a new one every draw would run the page's effects every draw
  const ctx = useMemo(() => ({ docked: true, params: { id: shown, via: "swipe" } }), [shown]);
  if (!id) return !ready ? <View style={{ flex: 1 }} /> : (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6, padding: 30 }}>
      <Logo height={92} />
      <T size={23} weight="display" style={{ marginTop: 8 }}>no chats yet</T>
      <T size={15} color={c.muted2} center>the duck would text you, but it has no thumbs.</T>
      <Row gap={8} style={{ marginTop: 12 }}><Button icon="compose" label="start a chat" onPress={onNew} /><Button kind="soft" icon="addfriend" label="find friends" onPress={() => router.push("/friends")} /></Row>
    </View>
  );
  return (
    <>
      <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
        <PeekCtx.Provider key={board ? `board:${space}` : id} value={ctx}>{board ? <BoardPage /> : <ChatPage />}</PeekCtx.Provider>
      </View>
      {!room ? null : space && !isSpaceKey(space) ? <OrgPeople id={space} /> : people && people.length > 1 ? <People groups={[["in this chat", people]]} /> : null}
    </>
  );
}

function OrgPeople({ id }: { id: string }) {
  const q = useOrg(id);
  const all = ((q.data?.members ?? []) as { role: string; title?: string | null; user: Person | null }[]).filter((m) => m.user);
  const row = (m: (typeof all)[number]): Person => ({ ...m.user!, title: m.title ?? (m.role === "owner" ? "president" : null) });
  return <People groups={[["officers", all.filter((m) => m.role !== "member").map(row)], ["members", all.filter((m) => m.role === "member").map(row)]]} />;
}

function People({ groups }: { groups: [string, Person[]][] }) {
  const c = useColors();
  const [more, setMore] = useState(false);
  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ width: 244, flexGrow: 0, flexShrink: 0, borderLeftWidth: 1, borderLeftColor: c.div }} contentContainerStyle={{ padding: 10, paddingTop: 14, gap: 0 }}>
      {groups.filter(([, p]) => p.length).map(([name, p], g) => (
        <View key={name} style={{ marginTop: g ? 14 : 0 }}>
          <T size={14.5} weight="black" color={c.muted2} style={{ paddingHorizontal: 8, paddingBottom: 4 }}>{name} · {p.length}</T>
          {(more ? p : p.slice(0, 60)).map((u) => (
            <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={u.full_name} onPress={() => router.push(`/u/${u.id}` as never)}
              style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
              <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14.5} weight="bold" asis lines={1}>{u.full_name}</T>
                {u.title ? <T size={12.5} color={c.muted2} asis lines={1}>{u.title}</T> : null}
              </View>
            </Pressable>
          ))}
          {!more && p.length > 60 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setMore(true)} style={{ padding: 8 }}>show all</T> : null}
        </View>
      ))}
    </ScrollView>
  );
}
