import { Linking, Pressable, View } from "react-native";
import { ADDRESS, Block, COMPANY, CONTACT, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

export default function Contact() {
  const c = useColors();
  const row = (title: string, body: string, subject: string) => (
    <Pressable key={title} accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`)} style={{ padding: 18, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
      <T size={18} weight="display">{title}</T>
      <T size={15} color={c.muted2}>{body}</T>
      <T size={14.5} weight="black" color={c.blueInk}>{CONTACT}</T>
    </Pressable>
  );
  return (
    <SitePage title="contact" lead="a real person reads every message.">
      <View style={{ gap: 12 }}>
        {row("help with your account", "can't sign in, a problem with a task or a payment, or something isn't working.", "help with my account")}
        {row("report a safety concern", "tell us what happened and who was involved. we look at these first.", "safety concern")}
        {row("bring rally to your school", "students, student government and campus offices: we'd like to hear from you.", "rally at my school")}
        {row("press and partnerships", "local businesses with student deals, and anyone writing about campus life.", "press / partnership")}
      </View>
      <Block title="who we are"><T size={16.5} asis style={{ lineHeight: 25 }}>{COMPANY}, maker of Rally{"\n"}{ADDRESS.join("\n")}{"\n"}{CONTACT}</T></Block>
    </SitePage>
  );
}
