// Regular spots: you say where you're a regular, and see who else said the same place. Nothing here comes from
// your location: only what you add yourself, and only people who picked that place too can see you on it.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function Regulars() {
  const c = useColors();
  const toast = useToast();
  const mine = useQuery({ queryKey: ["spotsMine"], queryFn: api.spotsMine });
  const pop = useQuery({ queryKey: ["spotsPopular"], queryFn: api.spotsPopular });
  const [place, setPlace] = useState("");
  const set = async (p: string, on: boolean) => { try { await api.spotSet(p, on); setPlace(""); mine.refetch(); pop.refetch(); toast(on ? "added" : "removed"); } catch (e) { toast(friendlyError(e)); } };
  const have = new Set((mine.data ?? []).map((s) => s.place.toLowerCase()));
  const more = (pop.data ?? []).filter((p) => !have.has(p.place.toLowerCase()));
  return (
    <Screen title="regular spots">
      <T size={14} color={c.muted2}>somewhere you're always at? add it, and you'll see who else is a regular there. rally never works this out from your location. it's only the places you add, and only other people who added the same place can see you on it.</T>
      <Row gap={8}>
        <View style={{ flex: 1 }}><Field value={place} onChangeText={setPlace} placeholder="a cafe, a library floor, the gym" maxLength={60} /></View>
        <Button small label="add" disabled={place.trim().length < 2} onPress={() => set(place, true)} />
      </Row>
      {more.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {more.map((p) => <Pressable key={p.place} onPress={() => set(p.place, true)} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={13} weight="bold" asis>{p.place} · {p.n}</T></Pressable>)}
        </View>
      ) : null}
      {mine.isLoading ? <Loading /> : !(mine.data ?? []).length ? <Empty title="no spots yet" sub="add one and see who else is always there" /> : (mine.data ?? []).map((s) => (
        <View key={s.key} style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <Row gap={8}><T size={17} weight="display" asis style={{ flex: 1 }}>{s.place}</T><T size={12.5} weight="bold" color={c.muted2} onPress={() => set(s.place, false)}>remove</T></Row>
          {s.people.length ? s.people.slice(0, 12).map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/u/${p.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={34} />
              <T size={14.5} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T>
              {p.friend ? <T size={12.5} color={c.muted2}>your friend</T> : null}
            </Pressable>
          )) : <T size={13.5} color={c.muted2}>nobody else has added this one yet. you'll see them here when they do.</T>}
        </View>
      ))}
    </Screen>
  );
}
