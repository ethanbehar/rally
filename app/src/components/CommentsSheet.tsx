// The comments panel, like the prototype: opened from the comment button or by tapping a post's description.
// The description sits at the top as the first line, then the comments, quick reactions and the box.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Comments } from "@/components/Comments";
import { Avatar, Row, Sheet, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export type CommentsFor = { type: "event" | "post" | "task" | "pin"; id: string; title?: string | null; by?: string | null; byPath?: string | null; body?: string | null };
let opener: ((x: CommentsFor) => void) | null = null;
export const openComments = (x: CommentsFor) => opener?.(x);

export function CommentsHost() {
  const c = useColors();
  const [x, setX] = useState<CommentsFor | null>(null);
  useEffect(() => { opener = setX; return () => { opener = null; }; }, []);
  if (!x) return null;
  return (
    <Sheet open onClose={() => setX(null)} title="comments" sub={x.title ? `on ${x.title}` : undefined}>
      {x.body ? (
        <Row gap={10} style={{ alignItems: "flex-start", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.div }}>
          <Avatar name={x.by ?? "rally"} path={x.byPath ?? null} size={32} />
          <T size={14.5} asis style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{x.by ?? "rally"}</T> {x.body}</T>
        </Row>
      ) : null}
      <View><Comments type={x.type} id={x.id} quick /></View>
    </Sheet>
  );
}
