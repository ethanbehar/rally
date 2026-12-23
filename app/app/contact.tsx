import { Linking, Platform, Pressable, View } from "react-native";
import { Address, Block, CONTACT, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

export default function Contact() {
  const c = useColors();
  const row = (title: string, body: string, subject: string) => Platform.OS === "web" ? (
    <li key={title}><a href={`mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`}><b>{title}</b><span>{body}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 17L17 7M9 7h8v8" /></svg></a></li>
  ) : (
    <Pressable key={title} accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`)} style={{ padding: 18, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
      <T size={18} weight="display">{title}</T>
      <T size={15} color={c.muted2}>{body}</T>
      <T size={14.5} weight="black" color={c.blueInk}>{CONTACT}</T>
    </Pressable>
  );
  return (
    <SitePage small title="contact" says="say hi." lead="it goes to one of two people. we read all of it." tone="wheat">
      {(() => { const all = [
        row("help with my account", "can't sign in, a problem with a task or a payment, or something isn't working.", "help with my account"),
        row("something isn't safe", "tell us what happened and who was involved. we look at these first.", "safety concern"),
        row("bring rally to my school", "students, student government and campus offices: yes please.", "rally at my school"),
        row("press, or a local business", "local businesses with student deals, and anyone writing about campus life.", "press / partnership"),
      ]; return Platform.OS === "web" ? <ul className="rows0" style={{ marginBottom: 60 }}>{all}</ul> : <View style={{ gap: 12 }}>{all}</View>; })()}
      <Block title="by post"><Address /></Block>
    </SitePage>
  );
}
