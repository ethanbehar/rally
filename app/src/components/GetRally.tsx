import { router } from "expo-router";
import { View } from "react-native";
import { Button, Logo, Row, T } from "@/components/ui";
import { useSession } from "@/hooks/session";
import { useColors, rad } from "@/lib/theme";

/** The bottom of every public page: open it in Rally if you're signed in, otherwise get Rally. Your school email
 *  decides the rest: an open school signs you in, any other school puts you on its list. */
export function GetRally({ open, label = "get rally" }: { open: string; label?: string }) {
  const c = useColors();
  const { session } = useSession();
  if (session) return <Button label="open in rally" onPress={() => router.push(open as never)} />;
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <Row gap={10}><Logo height={30} /><View style={{ flex: 1 }}><T size={16} weight="display">rally is the app for your campus</T><T size={13} color={c.muted2}>events, clubs, friends and deals. students only.</T></View></Row>
      <Button label={label} onPress={() => router.push("/join")} />
      <T size={12.5} color={c.muted2} center>sign up with your school email · not at your school yet? join its list</T>
    </View>
  );
}
