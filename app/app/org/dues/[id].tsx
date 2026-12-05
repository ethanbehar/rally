import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { Button, Row, T, withSide } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import { useColors } from "@/lib/theme";

/** What dues on rally are before you turn them on: how members pay, where the money goes, what it costs. */
export default withSide(DuesIntro);
function DuesIntro() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const o = q.data?.org as any;
  const [open, setOpen] = useState(false);
  const how: { icon: IconName; title: string; body: string }[] = [
    { icon: "dollar", title: "you set the amount", body: "per semester or per year. you can also collect for tickets, trips and merch." },
    { icon: "people", title: "members pay in the app", body: "by card, from your org's page. everyone can see what they owe." },
    { icon: "check", title: "you see who's paid", body: "a live list of who's paid and who hasn't. no spreadsheets, no venmo screenshots." },
    { icon: "bank", title: "money goes where it should", body: "straight to your student union account, or your org's bank account. only officers and the treasurer see it." },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <LinearGradient colors={["#F6D9A8", "#F3C9C6", c.bg]} locations={[0, 0.6, 1]} style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 30, gap: 14 }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/org/${id}`))} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(255,253,246,0.7)", alignItems: "center", justifyContent: "center" }}><Icon name="back" size={17} color={c.ink} /></Pressable>
          {/* a little receipt: what a member sees when they pay */}
          <View style={{ alignSelf: "center", width: 230, padding: 16, borderRadius: 18, backgroundColor: "#fffdf6", gap: 6, transform: [{ rotate: "-3deg" }], shadowColor: "#28140a", shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}>
            <T size={11} weight="black" color={c.muted2} style={{ letterSpacing: 1 }}>DUES · SPRING</T>
            <T size={15} weight="black" asis lines={1}>{o?.name ?? "your club"}</T>
            <T size={34} weight="display" color={c.money}>$25</T>
            <View style={{ height: 1, backgroundColor: c.div, marginVertical: 2 }} />
            <Row gap={6}><View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: "#4E9A6B", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} color="#fffdf6" stroke={3} /></View><T size={13} weight="bold">paid · thanks!</T></Row>
          </View>
          <T size={32} weight="display" center>dues, without the chasing</T>
          <T size={15} color={c.muted2} center>collect dues right in rally. members pay in a tap, you see who's paid, and the money lands where your club keeps it.</T>
        </LinearGradient>
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          {how.map((h, i) => (
            <View key={h.title} style={{ flexDirection: "row", gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: [c.butter, c.pinkLight, c.blue, c.lav][i % 4], alignItems: "center", justifyContent: "center" }}><Icon name={h.icon} size={18} color={c.ink} /></View>
              <View style={{ flex: 1, gap: 2 }}><T size={15.5} weight="black">{h.title}</T><T size={13.5} color={c.muted2}>{h.body}</T></View>
            </View>
          ))}
          <View style={{ padding: 14, borderRadius: 18, backgroundColor: c.soft, gap: 4 }}>
            <T size={14} weight="black">what it costs</T>
            <T size={13.5} color={c.muted2}>card processing (about 2.9% + 30¢ a payment) comes out of each payment, the same as any card reader.</T>
          </View>
          <T size={12.5} color={c.muted2} center>you can change the amount or turn dues off anytime in your org's settings.</T>
        </View>
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.div }}>
        <Button label={o?.money_on ? "change dues" : "set up dues"} onPress={() => setOpen(true)} />
      </View>
      <MoneySetup org={o ? { id: o.id, name: o.name } : null} open={open} start={["dues"]} onClose={() => setOpen(false)} onDone={() => { setOpen(false); qc.invalidateQueries({ queryKey: ["org", id] }); router.back(); }} />
    </View>
  );
}
