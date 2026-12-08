// The wall: one small mark from everyone at the school, left when they joined (or later, from here). The founding
// members' marks come first with a gold edge. You can see which are your friends', and change or remove your own.
import { FoundingBadge } from "@/components/Founding";
import { ReportSheet } from "@/components/ReportSheet";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { DrawView } from "@/components/Draw";
import { MarkMaker } from "@/components/MarkMaker";
import { useHomeLook } from "@/components/HomeExtras";
import { Avatar, Button, Founding, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function Wall() {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const look = useHomeLook();
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const wall = useQuery({ queryKey: ["drawField", null], queryFn: () => api.drawField(null) });
  const [pick, setPick] = useState<api.Mark | null>(null);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const [making, setMaking] = useState(false);
  const [friendsOn, setFriendsOn] = useState(false);
  const marks = wall.data ?? [];
  const mine = marks.find((m) => m.mine) ?? null;
  const up = marks.filter((m) => m.status === "approved" || m.mine);
  const W = Math.min(width, 520) - 32;
  const per = W > 360 ? 6 : 5, gap = 8, cell = Math.floor((W - 24 - gap * (per - 1)) / per);
  const friendCount = up.filter((m) => m.friend).length;
  const done = () => { setMaking(false); wall.refetch(); look.refetch(); };
  return (
    <Screen title="the wall">
      <T size={14} color={c.muted2}>everyone leaves one mark when they join. the first ones here get the gold edge.</T>
      {wall.isLoading ? <Loading /> : (
        <View style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, gap: 10 }}>
          <Row gap={8}>
            <T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{up.length} mark{up.length === 1 ? "" : "s"}</T>
            {friendCount ? (
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: friendsOn }} onPress={() => setFriendsOn(!friendsOn)} style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: friendsOn ? c.ink : c.soft }}>
                <T size={12} weight="bold" color={friendsOn ? c.bg : c.ink}>{friendsOn ? "showing your friends" : `find your ${friendCount} friend${friendCount === 1 ? "" : "s"}`}</T>
              </Pressable>
            ) : null}
          </Row>
          {up.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
              {up.map((m) => (
                <Pressable key={m.id} accessibilityLabel={`${m.mine ? "Your" : m.name + "'s"} mark`} onPress={() => setPick(m)}
                  style={{ width: cell, height: cell, borderRadius: cell * 0.3, alignItems: "center", justifyContent: "center", backgroundColor: m.kind === "draw" ? c.bg : "transparent",
                    borderWidth: m.founding || m.mine ? 2.5 : m.kind === "draw" ? 1 : 0, borderColor: m.mine ? c.ink : m.founding ? "#E0A23A" : c.div, opacity: m.status === "pending" ? 0.5 : friendsOn && !m.friend && !m.mine ? 0.22 : 1 }}>
                  <DrawView strokes={m.strokes} sticker={m.sticker} color={m.color} size={m.founding || m.mine || m.kind === "draw" ? cell - 6 : cell} />
                </Pressable>
              ))}
            </View>
          ) : <T size={14} color={c.muted2} center style={{ paddingVertical: 20 }}>nobody's left a mark yet. yours can be the first.</T>}
        </View>
      )}
      {making || (!wall.isLoading && !mine) ? (
        <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, gap: 10 }}>
          <T size={17} weight="display">{mine ? "change your mark" : "leave your mark"}</T>
          <MarkMaker week={null} label={mine ? "replace mine" : "add it to the wall"} onDone={done} />
          {mine ? <T size={13} weight="bold" color={c.muted2} center onPress={() => setMaking(false)}>keep the one i have</T> : null}
        </View>
      ) : mine ? (
        <Row gap={12} style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <DrawView strokes={mine.strokes} sticker={mine.sticker} color={mine.color} size={52} />
          <View style={{ flex: 1 }}>
            <T size={15} weight="bold">{mine.status === "pending" ? "yours is waiting for a quick look" : "yours is on the wall"}</T>
            <T size={12.5} color={c.muted2}>{mine.status === "pending" ? "a campus mod checks drawings before everyone sees them" : "you can change it whenever you like"}</T>
          </View>
          <Button small kind="soft" label="change" onPress={() => setMaking(true)} />
        </Row>
      ) : null}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.mine ? "your mark" : pick ? pick.name : ""}>
        {pick ? (
          <>
            <View style={{ alignSelf: "center" }}><DrawView strokes={pick.strokes} sticker={pick.sticker} color={pick.color} size={150} /></View>
            <Row gap={8} style={{ alignSelf: "center" }}>
              <Avatar name={pick.name} path={pick.avatar_path} id={pick.user_id} size={30} /><T size={14} weight="bold" asis>{pick.name}</T>
              {pick.founding ? <FoundingBadge /> : null}{pick.friend ? <T size={12.5} color={c.muted2}>your friend</T> : null}
            </Row>
            {pick.mine ? (
              <>
                <Button label="change it" onPress={() => { setPick(null); setMaking(true); }} />
                <Button kind="outline" label="take it off the wall" onPress={async () => { setPick(null); try { await api.drawingMineRemove(null); done(); toast("taken off the wall"); } catch (e) { toast(friendlyError(e)); } }} />
              </>
            ) : <Button kind="soft" label="see their profile" onPress={() => { const id = pick.user_id; setPick(null); router.push(`/u/${id}`); }} />}
            {pick.mine ? null : <T size={13} weight="bold" color={c.muted2} center onPress={() => { const t = { id: pick.user_id, name: pick.name }; setPick(null); setRep(t); }}>report this</T>}
            {!pick.mine && (role.data === "admin" || role.data === "mod") ? <Button kind="outline" label="take it down" onPress={async () => { const id = pick.id; setPick(null); try { await api.drawingReview(id, false); wall.refetch(); toast("taken down · they've been told"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
          </>
        ) : null}
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
