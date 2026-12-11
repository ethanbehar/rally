import { pol } from "@/lib/frost";
// How to decide on a new org, for moderators and admins: the same answer every time, whoever is reviewing.
// The rules are written to leave as little to taste as possible. Change the words here and everyone sees them.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useColors, rad } from "@/lib/theme";
import { Icon } from "./Icon";
import { Card, Row, T } from "./ui";

const YES: [string, string][] = [
  ["it exists outside rally", "one piece of proof that is older than the request (list below)"],
  ["it's more than one person", "two or more students at this school run it or show up to it"],
  ["it's for students here", "and nothing about it breaks rally's rules"],
];
const PROOF_OK = [
  "it's on the school's club list, student government site or greek life site",
  "an instagram, website or public group with posts from at least two weeks ago",
  "a flyer, a past event listing, or a mention in the school paper",
  "a second student with a school email says they help run it",
];
const PROOF_NO = [
  "\"trust me\" or a description with nothing to look at",
  "a page made the same day as the request, with nothing on it",
  "a private account you can't see into",
  "followers alone, with no posts or events",
];
const NO: [string, string][] = [
  ["nothing outside rally yet", "decline, and tell them to come back after a first meeting or once there's a page. a group chat or an interest page works in the meantime."],
  ["one person, or a business", "a tutoring side hustle, a brand, an off-campus company: not an org. businesses belong in deals."],
  ["it already exists", "decline and point them to the org that's there, so they can ask to be made an officer."],
  ["pretending to be official", "using the school's name, a department's or a real club's without proof. \"official\" needs a staff email or the school's own listing."],
  ["a joke, or against the rules", "troll names, hate, hazing, anything illegal."],
];

export function OrgReviewGuide() {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const line = (ok: boolean, t: string) => (
    <Row key={t} gap={8} style={{ alignItems: "flex-start" }}>
      <View style={{ marginTop: 3 }}><Icon name={ok ? "check" : "close"} size={11} color={ok ? c.blueInk : c.roseInk} stroke={3} /></View>
      <T size={13.5} style={{ flex: 1 }}>{t}</T>
    </Row>
  );
  const pair = ([a, b]: [string, string]) => (
    <View key={a} style={{ gap: 1 }}><T size={14} weight="bold">{a}</T><T size={13} color={c.muted2}>{b}</T></View>
  );
  return (
    <Card style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="list" size={16} color={c.ink} /></View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="black">how to decide</T>
          <T size={12.5} color={c.muted2}>approve when all three are true. the school recognising it is not one of them.</T>
        </View>
        <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} /></View>
      </Pressable>
      {open ? (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 8 }}>
            <T size={12.5} weight="black" color={c.blueInk}>approve when all three are true</T>
            {YES.map(pair)}
          </View>
          <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.butter, gap: 3 }}>
            <T size={14} weight="bold">unofficial is fine</T>
            <T size={13} color={c.muted2}>a student-run festival, news page or big yearly event that the school never recognised still counts, as long as the three things above are true. size doesn't matter either: six people who really meet is an org. approve it as a club, never as "official".</T>
          </View>
          <View style={{ gap: 6 }}>
            <T size={12.5} weight="black" color={c.muted2}>proof that counts (one is enough)</T>
            {PROOF_OK.map((t) => line(true, t))}
          </View>
          <View style={{ gap: 6 }}>
            <T size={12.5} weight="black" color={c.muted2}>proof that doesn't</T>
            {PROOF_NO.map((t) => line(false, t))}
          </View>
          <View style={{ gap: 8 }}>
            <T size={12.5} weight="black" color={c.roseInk}>decline when</T>
            {NO.map(pair)}
          </View>
          <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft, gap: 3 }}>
            <T size={14} weight="bold">can't tell?</T>
            <T size={13} color={c.muted2}>don't guess. message whoever made it and ask for one link from the list. if nothing comes back in three days, decline with "send proof and we'll approve it". a declined org can always ask again.</T>
          </View>
        </View>
      ) : null}
    </Card>
  );
}
