import { nameAmong } from "@/lib/format";
import { useMe } from "@/hooks/data";
import { answerPlan } from "@/components/Plans";
// A friend invited you to something (a plan): the first time you see it, a slim banner drops in from the top like a
// phone notification (TopBanner). It never covers the page: tap "i'm in" to answer, tap the banner to open the plan,
// pull it down for the detail and "can't", or flick it away / ignore it and it tucks itself up. Either way it's still
// in today. Each invite shows once; several come one after another. (Was a half-screen sheet until Dec 20.)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { usePlans, planWhen } from "@/components/Plans";
import { Avatar, Faces, Row, T, useToast } from "@/components/ui";
import { TopBanner } from "@/components/TopBanner";
import { Icon } from "@/components/Icon";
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
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setSeen(v ? JSON.parse(v) : []), () => setSeen([])); }, []);
  // waiting on you, someone else's, not cancelled, still ahead, not already shown
  const next = seen ? (plans.data ?? []).find((p) => !p.mine && !p.cancelled && p.me === "asked" && (!p.at || new Date(p.at).getTime() > Date.now() - 3600e3) && !seen.includes(p.id)) : null;
  const done = (id: string) => { const s = [...(seen ?? []), id].slice(-200); setSeen(s); AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {}); };
  const meP = useMe();
  // the banner leaves straight away; the answer saves behind it (and comes back if it fails)
  const answer = (yes: boolean) => { if (!next) return; void answerPlan(qc, next, yes, toast, meP.data?.id); };
  if (!next || town) return null;
  const inn = next.people.filter((x) => x.status === "in");
  const first = next.host.full_name.split(" ")[0];
  return (
    <TopBanner
      id={next.id}
      left={<Avatar name={next.host.full_name} path={next.host.avatar_path} id={next.host.id} size={40} />}
      title={`${first} invited you`}
      sub={[next.what, planWhen(next.at)].filter(Boolean).join(" · ")}
      onOpen={() => router.push(`/plan/${next.id}` as never)}
      onClose={() => done(next.id)}
      yes={{ label: "i'm in", onPress: () => answer(true) }}
      no={{ label: "can't", onPress: () => answer(false) }}
      more={
        <View style={{ gap: 6 }}>
          {next.place ? <Row gap={8}><Icon name="pin" size={14} color={c.denim} /><T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>{next.place}</T></Row> : null}
          <Row gap={8}>
            {inn.length ? <Faces names={inn.map((x) => x.full_name)} size={20} /> : <Icon name="people" size={14} color={c.denim} />}
            <T size={13.5} asis color={c.muted2}>{inn.length ? `${inn.map((x, _i, all) => nameAmong(x, all)).slice(0, 3).join(", ")}${inn.length > 3 ? ` +${inn.length - 3}` : ""} ${inn.length === 1 ? "is" : "are"} in` : "you'd be the first one in"}{next.seats ? ` · ${next.seats} spots` : ""}</T>
          </Row>
        </View>
      }
    />
  );
}
