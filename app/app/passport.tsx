import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { TextInput } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui";
import { friendlyError } from "@/lib/supabase";
import { fonts } from "@/lib/theme";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Board, TOWN, TOWN_FILL, TOWN_INK } from "@/components/Local";
import { BucketList } from "@/components/Bucket";
import { WentHost, coverOf, useWent } from "@/components/Activities";
import { Button, Empty, Loading, Row, Screen, Segmented, T } from "@/components/ui";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const pic = (p?: string | null) => (p ? publicUrl("media", p) : null);
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** Your passport: every place you've checked in to, the ones you want to go to, and the campus board. A friend's too. */
export default function PassportScreen() {
  return <WentHost><Passport /></WentHost>;
}

function Passport() {
  const c = useColors();
  const { u, tab: tabIn } = useLocalSearchParams<{ u?: string; tab?: string }>();
  const [tab, setTab] = useState<"been" | "want" | "list" | "board">(tabIn === "board" ? "board" : tabIn === "want" ? "want" : tabIn === "list" ? "list" : "been");
  const q = useQuery({ queryKey: ["passport", u ?? "me"], queryFn: () => api.passport(u) });
  const pp = q.data;
  const mine = !u;
  const w = useWent();
  if (q.isLoading) return <Screen title="passport"><Loading /></Screen>;
  if (!pp) return <Screen title="passport"><Empty title="can't open this passport" sub="you can see your friends' passports" /></Screen>;
  return (
    <Screen title={mine ? "your passport" : "their passport"}>
      <Row gap={10}>
        {[[pp.semester, "this semester"], [pp.total, "all time"], [pp.of ? `${Math.round((pp.total / pp.of) * 100)}%` : "0%", "of the list"]].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            <T size={26} weight="display">{String(n)}</T>
            <T size={12} color={c.muted2}>{String(l)}</T>
          </View>
        ))}
      </Row>
      {mine ? <Segmented look="tabs" options={[["been", `been · ${pp.been.length}`], ["want", `to go · ${pp.want.length}`], ["list", "bucket list"], ["board", "board"]]} value={tab} onChange={setTab} /> : null}
      {tab === "list" && mine ? <BucketList /> : tab === "board" && mine ? <Board full /> : tab === "want" && mine ? (
        pp.want.length ? (
          <View style={{ gap: 10 }}>
            {pp.want.map((x) => (
              <View key={x.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                <View style={{ width: 58, height: 58, borderRadius: 12, overflow: "hidden", backgroundColor: TOWN_FILL }}>{coverOf(x) ? <Image source={{ uri: coverOf(x)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15.5} weight="bold" asis lines={1}>{x.acts?.length ? x.acts[0].label : x.name}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{x.acts?.length ? [x.name, x.acts.length > 1 ? `+${x.acts.length - 1} more` : null].filter(Boolean).join(" · ") : [x.kind, x.area].filter(Boolean).join(" · ")}</T>
                  <T size={12.5} weight="bold" color={c.muted} onPress={() => w.later(x.id, true)} style={{ marginTop: 2 }}>remove</T>
                </View>
                <Pressable accessibilityLabel={`I went to ${x.name}`} onPress={() => w.went({ id: x.id, name: x.name, cover: x.cover }, x.acts?.[0]?.label)} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? "#3a302c" : c.ink })}>
                  <Icon name="check" size={14} color={c.bg} stroke={2.8} /><T size={14} weight="bold" color={c.bg}>went</T>
                </Pressable>
              </View>
            ))}
          </View>
        ) : <Empty title="nothing saved yet" sub="tap save on any activity or place and it shows up here" />
      ) : pp.been.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {pp.been.map((b, k) => (
            <View key={b.id} style={{ width: "48%", flexGrow: 1, borderRadius: 18, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <View style={{ height: 120, backgroundColor: TOWN_FILL }}>
                {pic(b.photo ?? b.place_image) ? <Image source={{ uri: pic(b.photo ?? b.place_image)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                <View style={{ position: "absolute", right: 8, top: 8, width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: TOWN, backgroundColor: "rgba(255,253,246,0.9)", alignItems: "center", justifyContent: "center", transform: [{ rotate: `${(k % 3) * 7 - 7}deg` }] }}>
                  <T size={10.5} weight="black" color={TOWN_INK}>{day(b.first_at)}</T>
                  {b.visits > 1 ? <T size={10} weight="bold" color={TOWN_INK}>×{b.visits}</T> : b.verified ? <Icon name="check" size={11} color={TOWN_INK} stroke={2.6} /> : null}
                </View>
              </View>
              <View style={{ padding: 10, gap: 2 }}>
                <T size={15} weight="display" asis lines={2}>{b.name}</T>
                {b.activity ? <T size={12.5} color={TOWN_INK} asis lines={1}>{b.activity}</T> : null}
                {b.caption ? <T size={12.5} color={c.muted2} asis lines={2}>{b.caption}</T> : null}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Empty title="no stamps yet" sub={mine ? "tap went on anything you've done and it's stamped here, with your photo if you add one" : "they haven't been anywhere yet"} />
          {mine ? <Button label="browse things to do" onPress={() => router.push("/campus?seg=activities")} /> : null}
        </View>
      )}
      {mine && tab !== "board" ? <T size={13} weight="bold" color={c.muted2} center onPress={() => router.push("/campus?seg=places")}>browse places</T> : null}
    </Screen>
  );
}

