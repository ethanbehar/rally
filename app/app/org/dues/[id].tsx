import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { Button, Row, Steps, T, withSide, SideFrame } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import { useColors, rad, fx } from "@/lib/theme";

/** What dues on rally are before you turn them on: how members pay, where the money goes, what it costs. */
export default withSide(DuesIntro);
function DuesIntro() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const o = q.data?.org;
  const [open, setOpen] = useState(false);
  const how: { icon: IconName; label: string }[] = [{ icon: "dollar", label: "set the amount" }, { icon: "people", label: "members pay" }, { icon: "check", label: "see who's paid" }];
  return (
    <SideFrame>
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <LinearGradient colors={["#F6D9A8", fx.blush, c.bg]} locations={[0, 0.6, 1]} style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 30, gap: 14 }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/org/${id}`))} style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: "rgba(255,253,246,0.7)", alignItems: "center", justifyContent: "center" }}><Icon name="back" size={17} color={c.ink} /></Pressable>
          {/* a little receipt: what a member sees once they're marked paid */}
          <View style={{ alignSelf: "center", width: 230, padding: 16, borderRadius: rad.lg, backgroundColor: fx.cream, gap: 6, transform: [{ rotate: "-3deg" }], shadowColor: fx.shadow, shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}>
            <T size={11} weight="black" color={c.muted2} style={{ letterSpacing: 1 }}>DUES · SPRING</T>
            <T size={15} weight="black" asis lines={1}>{o?.name ?? "your org"}</T>
            <T size={34} weight="display" color={c.money}>$25</T>
            <View style={{ height: 1, backgroundColor: c.div, marginVertical: 2 }} />
            <Row gap={6}><View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: fx.green, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} color={fx.cream} stroke={3} /></View><T size={13} weight="bold">paid · thanks!</T></Row>
          </View>
          <T size={32} weight="display" center>dues, without the chasing</T>
          
        </LinearGradient>
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <Steps steps={how} />
          <T size={12.5} color={c.muted2} center>the money goes straight to your org. rally never holds it.</T>
        </View>
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.div }}>
        <Button label={o?.money_on ? "change dues" : "set up dues"} onPress={() => setOpen(true)} />
      </View>
      <MoneySetup org={o ? { id: o.id, name: o.name } : null} open={open} start={["dues"]} onClose={() => setOpen(false)} onDone={() => { setOpen(false); qc.invalidateQueries({ queryKey: ["org", id] }); router.back(); }} />
    </View>
    </SideFrame>
  );
}
