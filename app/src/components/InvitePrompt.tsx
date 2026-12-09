// A friend invited you to something (a plan): the first time you see it, on opening the app or while you're in it,
// it comes up from the bottom as its own card, so it doesn't get lost in the today strip. Half the screen, not all of
// it: you can answer (i'm in / can't) or put it off ("decide later" or swipe it down), and then it lives in today like
// before. Each invite comes up once; several at a time come one after another.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { usePlans, planWhen } from "@/components/Plans";
import { Avatar, Button, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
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
  const next = seen ? (plans.data ?? []).find((p) => !p.mine && !p.cancelled && p.me === "asked" && new Date(p.at).getTime() > Date.now() - 3600e3 && !seen.includes(p.id)) : null;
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
      <View style={{ gap: 16, paddingBottom: 4 }}>
        <Row gap={12}>
          <Avatar name={next.host.full_name} path={next.host.avatar_path} id={next.host.id} size={52} />
          <View style={{ flex: 1 }}>
            <T size={14} weight="bold" color={c.roseInk} asis>{next.host.full_name.split(" ")[0]} invited you</T>
            <T size={24} weight="display" asis lines={3}>{next.what}</T>
          </View>
        </Row>
        <View style={{ gap: 4 }}>
          <T size={16} weight="bold" asis>{planWhen(next.at)}{next.place ? ` · ${next.place}` : ""}</T>
          <T size={14} color={c.muted2} asis>{inn.length ? `${inn.map((x) => x.full_name.split(" ")[0]).slice(0, 3).join(", ")}${inn.length > 3 ? ` +${inn.length - 3}` : ""} ${inn.length === 1 ? "is" : "are"} in` : "you'd be the first one in"}{next.seats ? ` · ${next.seats} spots` : ""}</T>
        </View>
        <Row gap={10}>
          <Button kind="soft" label="can't" style={{ flex: 1 }} disabled={busy} onPress={() => answer(false)} />
          <Button label="i'm in" icon="check" style={{ flex: 1.4 }} loading={busy} onPress={() => answer(true)} />
        </Row>
        <Row gap={10} style={{ justifyContent: "center" }}>
          <Button small kind="soft" label="see the plan" onPress={() => { done(next.id); router.push(`/plan/${next.id}` as never); }} />
          <Button small kind="soft" label="decide later" onPress={() => done(next.id)} />
        </Row>
      </View>
    </Sheet>
  );
}
