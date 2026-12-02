// The flyer maker draws on a web canvas, so for now it lives on rallyu.app. In the phone apps this says so and
// lets you add a picture instead.
import { Button, Sheet, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export type FlyerCtx = { title: string; when: string; place: string; free: string; host: string; details?: string; dates?: { d: string; t: string }[]; link?: string };

export function FlyerMaker({ open, onClose }: {
  open: boolean; onClose: () => void; ctx: FlyerCtx; org?: { name?: string | null; category?: string | null; description?: string | null; logo?: string | null } | null;
  onUse: (dataUrl: string) => void; onTitle?: (t: string) => void;
}) {
  const c = useColors();
  return (
    <Sheet open={open} onClose={onClose} title="make a flyer">
      <T size={14.5} color={c.muted2}>the flyer maker is on rallyu.app for now. make one there, save it to your photos, then add it here as your picture.</T>
      <Button label="ok" onPress={onClose} />
    </Sheet>
  );
}
