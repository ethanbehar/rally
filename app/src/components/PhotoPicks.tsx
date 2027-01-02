// The photos in an album: press one to see it large, or "select" and pick as many as you like, then save, share, sort or remove them all at
// once. Anybody in the album can save and share. Sorting is for whoever looks after it, and removing is for them and for your own.
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { openPhoto } from "@/components/PhotoViewer";
import { Button, Field, PageTabs, Sheet, T, useToast } from "@/components/ui";
import { downloadFiles, getPhotos, shareFiles, sharesFiles } from "@/lib/savePhotos";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export type Shot = { id: string; url: string; /** it can be taken out by you */ mine?: boolean; folder?: string | null };
export function PhotoPicks({ title, list, onOpen, onRemove, onFolder }: { title: string; list: Shot[]; /** its own viewer, if it has one */ onOpen?: (s: Shot) => void; onRemove?: (ids: string[]) => Promise<unknown>; /** they look after the album */ onFolder?: (ids: string[], folder: string | null) => Promise<unknown> }) {
  const c = useColors(), toast = useToast(), [on, setOn] = useState(false), [got, setGot] = useState<Set<string>>(new Set()), [w, setW] = useState(0), [in_, setIn] = useState("all"), [busy, setBusy] = useState(""), [files, setFiles] = useState<File[] | null>(null), [sort, setSort] = useState(false), [name, setName] = useState("");
  const folders = [...new Set(list.map((x) => x.folder).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), at = in_ !== "all" && !folders.includes(in_) ? "all" : in_, shown = at === "all" ? list : list.filter((x) => x.folder === at);
  const cols = w > 900 ? 6 : w > 620 ? 5 : w > 460 ? 4 : 3, cell = Math.floor((w - 3 * (cols - 1)) / cols), picks = list.filter((x) => got.has(x.id)), all = shown.length > 0 && shown.every((x) => got.has(x.id)), removable = picks.filter((x) => x.mine), phone = typeof window !== "undefined" && !!window.matchMedia?.("(pointer:coarse)").matches, shares = sharesFiles();
  useEffect(() => { setFiles(null); }, [got]);
  const stop = () => { setOn(false); setGot(new Set()); }, flip = (x: string) => setGot((g) => { const n = new Set(g); if (!n.delete(x)) n.add(x); return n; });
  const ready = async () => { setBusy("0"); try { return await getPhotos(picks.map((x) => x.url), title, (n) => setBusy(String(n))); } catch (e) { toast(friendlyError(e)); return null; } finally { setBusy(""); } };
  const download = async () => { const f = files ?? (await ready()); if (!f) return; try { await downloadFiles(f, title); stop(); } catch (e) { toast(friendlyError(e)); } };
  // a phone only opens its share sheet straight from a press. if getting them took too long it asks for one more
  const share = async () => { const t = Date.now(), f = files ?? (await ready()); if (!f) return; if (Date.now() - t > 4000 && !files) { setFiles(f); return; } try { if (await shareFiles(f)) stop(); } catch { setFiles(f); } };
  const act = (label: string, icon: IconName, go: () => void, off?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={off || !!busy} onPress={go} style={(st) => ({ alignItems: "center", justifyContent: "center", gap: 3, minWidth: 58, height: 50, paddingHorizontal: 6, borderRadius: rad.md, opacity: off || busy ? 0.35 : 1, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name={icon} size={19} color={c.ink} /><T size={12} weight="bold">{label}</T></Pressable>;
  const word = (label: string, go: () => void) => <Pressable accessibilityRole="button" hitSlop={8} onPress={go} style={({ pressed }) => ({ height: 34, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><T size={15} weight="bold">{label}</T></Pressable>;
  const move = async (f: string | null) => { setSort(false); setName(""); try { await onFolder!(picks.map((x) => x.id), f); stop(); } catch (e) { toast(friendlyError(e)); } };
  if (!list.length) return null;
  return (
    <View style={{ gap: 10 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 36 }}>
        {folders.length ? <View style={{ flex: 1, minWidth: 0 }}><PageTabs options={[["all", "all"], ...folders.map((f) => [f, f] as const)]} value={at} onChange={setIn} /></View> : <T size={14} color={c.muted2} style={{ flex: 1 }}>{list.length} {list.length === 1 ? "photo" : "photos"}</T>}
        {on ? <>{word(all ? "none" : "all", () => setGot(all ? new Set() : new Set(shown.map((x) => x.id))))}{word("done", stop)}</> : word("select", () => setOn(true))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, borderRadius: rad.md, overflow: "hidden" }}>
        {w ? shown.map((p, i) => { const sel = got.has(p.id); return (
          <Pressable key={p.id} accessibilityRole={on ? "checkbox" : "imagebutton"} accessibilityState={on ? { checked: sel } : undefined} accessibilityLabel={`Photo ${i + 1}`} delayLongPress={260} onLongPress={() => { if (!on) setOn(true); flip(p.id); }} onPress={() => (on ? flip(p.id) : onOpen ? onOpen(p) : openPhoto(shown.map((x) => x.url), i))} style={{ width: cell, height: cell, backgroundColor: c.soft }}>
            <Image source={{ uri: p.url }} style={{ width: cell, height: cell, opacity: sel ? 0.72 : 1 }} contentFit="cover" />
            {on ? <View style={{ position: "absolute", right: 7, bottom: 7, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#FFFDF6", backgroundColor: sel ? c.ink : "rgba(20,14,10,0.28)", alignItems: "center", justifyContent: "center" }}>{sel ? <Icon name="check" size={12} color={c.bg} stroke={3.2} /> : null}</View> : null}
          </Pressable>); }) : null}
      </View>
      {on ? <View style={{ position: "sticky", bottom: 14, zIndex: 20, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 5, paddingLeft: 16, paddingRight: 8, borderRadius: rad.lg, backgroundColor: c.card, boxShadow: "0 8px 30px rgba(30,20,15,0.22)" } as object}>
        <T size={15} weight="bold" style={{ marginRight: 8 }}>{busy ? `getting ${busy} of ${picks.length}` : picks.length}</T>
        {files ? <Button small label={phone ? "save or share" : "share"} onPress={() => { void share(); }} /> : <>
          {phone && shares ? act("save", "download", () => { void share(); }, !picks.length) : act("download", "download", () => { void download(); }, !picks.length)}
          {!phone && shares ? act("share", "share", () => { void share(); }, !picks.length) : null}
          {onFolder ? act("folder", "folder", () => setSort(true), !picks.length) : null}
          {onRemove ? act("remove", "trash", () => Alert.alert(`remove ${removable.length === 1 ? "this photo" : `these ${removable.length} photos`}?`, removable.length < picks.length ? "only the ones you added. the rest stay." : "they're gone for everyone", [{ text: "keep", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await onRemove(removable.map((x) => x.id)); stop(); } catch (e) { toast(friendlyError(e)); } } }]), !removable.length) : null}</>}
      </View> : null}
      <Sheet open={sort} onClose={() => setSort(false)} title={`put ${picks.length === 1 ? "it" : `these ${picks.length}`} in`}>
        <View>{[...folders.map((f) => [f, f] as [string | null, string]), ...(picks.some((x) => x.folder) ? [[null, "no folder"] as [string | null, string]] : [])].map(([k, l]) => <Pressable key={l} accessibilityRole="button" onPress={() => { void move(k); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, opacity: pressed ? 0.6 : 1 })}><Icon name={k ? "folder" : "close"} size={17} color={c.ink} /><T size={15.5} weight="bold" asis>{l}</T></Pressable>)}</View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><Field value={name} onChangeText={setName} placeholder="new folder, e.g. day 1" maxLength={40} /></View><Button small label="add" disabled={!name.trim()} onPress={() => { void move(name.trim()); }} /></View>
      </Sheet>
    </View>);
}
