// A friend invited you to something (a plan): the first time you see it, on opening the app or while you're in it,
// it comes up from the bottom as its own card, so it doesn't get lost in the today strip. Half the screen, not all of
// it: you can answer (i'm in / can't) or put it off ("decide later" or swipe it down), and then it lives in today like
// before. Each invite comes up once; several at a time come one after another.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { usePlans, planWhen } from "@/components/Plans";
import { Avatar, Button, Faces, Row, Sheet, T, useToast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { LinearGradient } from "expo-linear-gradient";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { useScope } from "@/lib/scope";

const KEY = "rally.invitesSeen";

export function InvitePrompt() {
  const c = useColors();
  const town = useScope() === "town";
  const toast = useToast();
  const qc = useQueryClient();
  const plans = usePlans();
  const [seen, setSeen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setSeen(v ? JSON.parse(v) : []), () => setSeen([])); }, []);
  // waiting on you, someone else's, not cancelled, still ahead, not already shown
  const next = seen ? (plans.data ?? []).find((p) => !p.mine && !p.cancelled && p.me === "asked" && (!p.at || new Date(p.at).getTime() > Date.now() - 3600e3) && !seen.includes(p.id)) : null;
  const done = (id: string) => { const s = [...(seen ?? []), id].slice(-200); setSeen(s); AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {}); };
  const answer = async (yes: boolean) => {
    if (!next) return;
    setBusy(true);
    try { await api.planAnswer(next.id, yes); toast(yes ? `you're in · ${next.host.full_name.split(" ")[0]} will see` : "got it · they'll know you can't"); done(next.id);
      qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["week"] }); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  if (!next || town) return null;
  const inn = next.people.filter((x) => x.status === "in");
  return (
    <Sheet open onClose={() => done(next.id)}>
      <View style={{ gap: 14, paddingBottom: 4 }}>
        {/* the new style: a warm pink wash with who and what on it, like the cards in the feed */}
        <View style={{ borderRadius: rad.lg, overflow: "hidden", padding: 16, gap: 12 }}>
          <LinearGradient colors={[c.pink, c.pinkLight, c.card]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <Row gap={10}>
            <Avatar name={next.host.full_name} path={next.host.avatar_path} id={next.host.id} size={44} />
            <View style={{ height: 26, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.pinkInk }}><T size={12.5} weight="black" color={c.pinkLight} asis>{next.host.full_name.split(" ")[0]} invited you</T></View>
          </Row>
          <T size={28} weight="display" asis lines={3} style={{ lineHeight: 32 }}>{next.what}</T>
          <View style={{ gap: 6 }}>
            <Row gap={8}><Icon name="clock" size={15} color={c.pinkInk} /><T size={15} weight="bold" asis>{planWhen(next.at)}</T></Row>
            {next.place ? <Row gap={8}><Icon name="pin" size={15} color={c.pinkInk} /><T size={15} weight="bold" asis>{next.place}</T></Row> : null}
            {next.stops?.length ? <Row gap={8}><Icon name="list" size={15} color={c.pinkInk} /><T size={14.5} asis style={{ flex: 1 }}>then {next.stops.map((x) => x.what).join(", then ")}</T></Row> : null}
            <Row gap={8}>
              {inn.length ? <Faces names={inn.map((x) => x.full_name)} size={22} /> : <Icon name="people" size={15} color={c.pinkInk} />}
              <T size={14} asis color={c.muted2}>{inn.length ? `${inn.map((x) => x.full_name.split(" ")[0]).slice(0, 3).join(", ")}${inn.length > 3 ? ` +${inn.length - 3}` : ""} ${inn.length === 1 ? "is" : "are"} in` : "you'd be the first one in"}{next.seats ? ` · ${next.seats} spots` : ""}</T>
            </Row>
          </View>
        </View>
        <Row gap={10}>
          <Button kind="soft" label="can't" style={{ flex: 1 }} disabled={busy} onPress={() => answer(false)} />
          <Button label="i'm in" icon="check" style={{ flex: 1.6 }} loading={busy} onPress={() => answer(true)} />
        </Row>
        <Row gap={22} style={{ justifyContent: "center" }}>
          <Pressable hitSlop={8} onPress={() => { done(next.id); router.push(`/plan/${next.id}` as never); }}><T size={13.5} weight="bold" color={c.muted2}>see the plan</T></Pressable>
          <Pressable hitSlop={8} onPress={() => done(next.id)}><T size={13.5} weight="bold" color={c.muted2}>decide later</T></Pressable>
        </Row>
      </View>
    </Sheet>
  );
}
