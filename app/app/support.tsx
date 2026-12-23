import { pol } from "@/lib/frost";
import { Linking, Platform, Pressable } from "react-native";
import { Block, CONTACT, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

export default function Support() {
  const c = useColors();
  return (
    <SitePage small title="help & support" says="something broke?" lead="tell us. a real person answers, usually the same day." tone="kraft">
      {Platform.OS === "web" ? <p style={{ marginBottom: 44 }}><a className="btn" href={`mailto:${CONTACT}`}>{CONTACT}</a></p> : <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT}`)} style={{ alignSelf: "flex-start", height: 44, paddingHorizontal: 26, borderRadius: rad.md, ...pol(c, c.ink), justifyContent: "center" }}><T size={16} weight="black" color={c.bg}>{CONTACT}</T></Pressable>}
      <Block title="i didn't get my sign-in code">check your junk folder; codes come from no-reply@rallyu.app. you can ask for a new one after a minute. the code only works for the school email you typed.</Block>
      <Block title="my name or photo was hidden">that happens when several people report it. scan your student ID in settings → verification and it comes back.</Block>
      <Block title="a task went wrong">open the task chat and choose "something's wrong" before confirming. the payment stays on hold while we look at it.</Block>
      <Block title="i want to delete my account">settings → delete account removes your profile, posts, chats and location right away.</Block>
      <Block title="i graduated">add a personal email in settings → after you graduate. your account moves to it when your school address shuts off.</Block>
      <Block title="anything else"><P>write to {CONTACT} with what happened and, if you can, a screenshot.</P></Block>
    </SitePage>
  );
}
