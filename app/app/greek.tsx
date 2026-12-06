import { router } from "expo-router";
import { useQueries } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const KINDS = [["all", "all"], ["frat", "fraternities"], ["sor", "sororities"], ["other", "co-ed & other"]] as const;
const kindOf = (o: any) => { const t = `${o.name} ${o.tagline ?? ""} ${o.about ?? ""}`.toLowerCase(); return /soror|women/.test(t) ? "sor" : /frat|brother|men's/.test(t) ? "frat" : "other"; };
// the rush quiz: each answer nudges toward words chapters use about themselves
const QUIZ = [
  { q: "a good friday night is", a: [["a big party", "social party mixer"], ["a small hangout", "brother sister close tight small"], ["a project or a game", "engineering service professional academic"]] },
  { q: "you want a chapter that's", a: [["big and everywhere", "largest social active"], ["small and close", "small close tight family"], ["built around a cause", "service philanthropy community volunteer"]] },
  { q: "what matters most", a: [["the house and events", "house social events"], ["grades and career", "academic professional career scholarship"], ["giving back", "service philanthropy volunteer"]] },
] as const;

/** Greek life: chapters by type, favorites, the rush quiz, and reminders for rush. */
export default function Greek() {
  const c = useColors();
  const toast = useToast();
  const orgs = useOrgs();
  const me = useMe();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("all");
  const [favs, setFavs] = useState<Record<string, boolean>>({});
  const [remind, setRemind] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [step, setStep] = useState(0);
  const [words, setWords] = useState("");
  useEffect(() => { AsyncStorage.multiGet(["rally.greek.favs", "rally.greek.remind"]).then(([f, r]) => { if (f[1]) setFavs(JSON.parse(f[1])); setRemind(r[1] === "1"); }).catch(() => {}); }, []);
  useEffect(() => { const p = (me.data as any)?.privacy; if (p && typeof p.rush_remind === "boolean") setRemind(p.rush_remind); }, [me.data]);
  const chapters = ((orgs.data ?? []) as any[]).filter((o) => o.kind === "greek");
  const status = useQueries({ queries: chapters.map((o) => ({ queryKey: ["rush", o.id], queryFn: () => api.myRush(o.id) })) });
  const fav = (id: string) => { const n = { ...favs, [id]: !favs[id] }; setFavs(n); AsyncStorage.setItem("rally.greek.favs", JSON.stringify(n)).catch(() => {}); };
  const score = (o: any) => { const t = `${o.name} ${o.tagline ?? ""} ${o.about ?? ""}`.toLowerCase(); return words.split(" ").filter((w) => w && t.includes(w)).length; };
  const done = step >= QUIZ.length;
  const list = chapters.filter((o) => kind === "all" || kindOf(o) === kind).sort((a, b) => (words ? score(b) - score(a) : 0) || Number(!!favs[b.id]) - Number(!!favs[a.id]) || a.name.localeCompare(b.name));
  return (
    <Screen title="greek life">
      <Row gap={8}>
        <Pressable accessibilityLabel="Rush quiz" onPress={() => { setStep(0); setWords(""); setQuiz(true); }} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.pink, gap: 2 })}><T size={15} weight="black">rush quiz</T><T size={12.5} color={c.pinkInk}>three questions, then your matches</T></Pressable>
        <Pressable accessibilityLabel="Rush reminders" accessibilityState={{ selected: remind }} onPress={async () => { const n = !remind; setRemind(n); AsyncStorage.setItem("rally.greek.remind", n ? "1" : "0").catch(() => {}); try { await api.updateMe({ privacy: { ...((me.data as any)?.privacy ?? {}), rush_remind: n } } as never); me.refetch(); toast(n ? "you'll get a notification when a chapter posts an event" : "reminders off"); } catch (e) { setRemind(!n); toast(friendlyError(e)); } }} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : remind ? c.blue : c.soft, gap: 2 })}><T size={15} weight="black">{remind ? "reminders on" : "remind me"}</T><T size={12.5} color={c.muted2}>when rush events go up</T></Pressable>
      </Row>
      <View accessibilityLabel="Kind of chapter" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {KINDS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", backgroundColor: kind === k ? c.ink : "transparent", borderWidth: 1, borderColor: kind === k ? c.ink : c.line }}><T size={13} weight="bold" color={kind === k ? c.bg : c.ink}>{label}</T></Pressable>)}
      </View>
      {words ? <Row><T size={13} weight="bold" color={c.roseInk} style={{ flex: 1 }}>sorted by your quiz</T><Pressable hitSlop={8} onPress={() => setWords("")}><T size={13} weight="bold" color={c.muted2}>clear</T></Pressable></Row> : null}
      {orgs.isLoading ? <Loading /> : !list.length ? <Empty title="no chapters here yet" sub="chapters show up as they join rally" /> : list.map((o) => {
        const st = status[chapters.findIndex((x) => x.id === o.id)]?.data as string | null | undefined;
        return (
          <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Avatar name={o.name} path={o.logo_path} id={o.id} size={50} square bg={o.color} />
            <View style={{ flex: 1 }}>
              <T size={15.5} weight="black" asis lines={1}>{o.name}</T>
              <T size={12.5} color={c.muted2} asis lines={1}>{o.tagline ?? "chapter"}</T>
              {st ? <T size={11.5} weight="black" color={c.roseInk}>{st === "bid" ? "you have a bid" : st === "invited" ? "you're invited" : st === "accepted" ? "you're in" : st === "interested" ? "you're on their list" : ""}</T> : null}
            </View>
            {st === "bid" ? <Button small label="open" onPress={() => router.push(`/bid/${o.id}`)} /> : null}
            <Pressable accessibilityLabel={favs[o.id] ? "Remove favorite" : "Favorite"} hitSlop={10} onPress={() => fav(o.id)}><Icon name="heart" size={20} color={favs[o.id] ? c.rose : c.muted} fill={favs[o.id] ? c.rose : "none"} /></Pressable>
          </Pressable>
        );
      })}
      <Sheet open={quiz} onClose={() => setQuiz(false)} title={done ? "your matches are sorted" : QUIZ[step].q}>
        {done ? (
          <>
            <T size={14} color={c.muted2}>the list is now in order of how well each chapter's own description fits your answers. it's a starting point; meeting them at rush tells you far more.</T>
            <Button label="see my matches" onPress={() => setQuiz(false)} />
          </>
        ) : QUIZ[step].a.map(([label, w]) => (
          <Pressable key={label} onPress={() => { setWords((words + " " + w).trim()); setStep(step + 1); }} style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 16, borderRadius: rad.lg, justifyContent: "center", backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}><T size={15.5} weight="bold">{label}</T></Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}
