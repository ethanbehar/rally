// signing out: a popup, from wherever you asked for it
import { Button, Sheet, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { lineFor } from "@/lib/duck";

export function SignOutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  return (
    <Sheet open={open} onClose={onClose} title="sign out?">
      <Button label="sign out here" onPress={() => { onClose(); toast(lineFor("leaving")); setTimeout(() => { void api.signOut(); }, 900); }} />
      <Button kind="soft" label="sign out everywhere" onPress={() => { onClose(); toast("signing out everywhere"); setTimeout(() => { void api.signOutEverywhere(); }, 900); }} />
    </Sheet>);
}
