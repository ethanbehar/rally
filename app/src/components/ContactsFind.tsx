import { pol } from "@/lib/frost";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { hashPhone, hashPhones } from "@/lib/contacts";
import { canReadContacts, readContactNumbers } from "@/lib/contactsRead";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** "find friends from your contacts": add your own number so friends find you, then check your address book. */
export function ContactsFind() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [num, setNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<api.ContactMatch[] | null>(null);
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const has = useQuery({ queryKey: ["hasPhone"], queryFn: api.hasPhone, enabled: open });

  const saveNum = async () => {
    const h = await hashPhone(num);
    if (!h) { toast("that doesn't look like a phone number"); return; }
    setBusy(true);
    try { await api.setPhone(h); setNum(""); qc.setQueryData(["hasPhone"], true); toast("friends with your number can find you now"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const forget = async () => { try { await api.setPhone(null); qc.setQueryData(["hasPhone"], false); toast("your number is removed"); } catch (e) { toast(friendlyError(e)); } };
  const check = async () => {
    setBusy(true);
    try {
      const nums = await readContactNumbers();
      if (!nums) { toast("rally needs permission to look at your contacts"); return; }
      const hashes = await hashPhones(nums);
      setFound(hashes.length ? await api.matchContacts(hashes) : []);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const add = async (id: string) => { try { await api.requestFriend(id); setAsked((a) => ({ ...a, [id]: true })); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); } };

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.line })}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><Icon name="people" size={19} /></View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold">find friends from your contacts</T>
          <T size={12.5} color={c.muted2}>{canReadContacts ? "see who you already know on rally" : "add your number so friends can find you"}</T>
        </View>
        <Icon name="chevron" size={16} color={c.muted2} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="find friends from your contacts" sub="it works both ways: you find them, and they find you">
        {/* two plain steps, each a card that says what it does and whether it's done */}
        <View style={{ padding: 12, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <Row gap={10}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: has.data ? c.ink : c.soft }}>{has.data ? <Icon name="check" size={13} color={c.bg} stroke={2.6} /> : <T size={13} weight="black">1</T>}</View>
            <View style={{ flex: 1 }}>
              <T size={15} weight="bold">add your number</T>
              <T size={12.5} color={c.muted2}>{has.data ? "friends who have your number saved can find you" : "so friends who have you saved can find you. it's never shown"}</T>
            </View>
            {has.data ? <Pressable hitSlop={8} onPress={forget}><T size={13} weight="bold" color={c.muted2}>remove</T></Pressable> : null}
          </Row>
          {has.data ? null : (
            <Row gap={8}>
              <View style={{ flex: 1 }}><Field value={num} onChangeText={setNum} placeholder="(518) 555-0123" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" /></View>
              <Button small label="add" loading={busy && !!num} onPress={saveNum} />
            </Row>
          )}
        </View>
        <View style={{ padding: 12, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <Row gap={10}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: found ? c.ink : c.soft }}>{found ? <Icon name="check" size={13} color={c.bg} stroke={2.6} /> : <T size={13} weight="black">2</T>}</View>
            <View style={{ flex: 1 }}>
              <T size={15} weight="bold">check your contacts</T>
              <T size={12.5} color={c.muted2}>{canReadContacts ? "see which of them are on rally. nobody is texted or invited" : "this step works in the rally app from the app store, not in a browser"}</T>
            </View>
          </Row>
          {canReadContacts ? <Button label={found ? "check again" : "check my contacts"} loading={busy && !num} onPress={check} /> : null}
        </View>
        <T size={12} color={c.muted2}>numbers are turned into a code on your phone before anything is sent, compared with people at your school, and not kept.</T>
        {found ? (
          found.length ? (
            <View style={{ gap: 4 }}>
              <T size={13} weight="bold" color={c.muted2}>{found.length} on rally</T>
              {found.map((u) => (
                <Pressable key={u.id} onPress={() => { setOpen(false); router.push(`/u/${u.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7 }}>
                  <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={44} />
                  <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{u.full_name}</T>
                  {u.friend === "accepted" ? <T size={13} weight="bold" color={c.muted2}>friends</T>
                    : u.friend === "pending" || asked[u.id] ? <T size={13} weight="bold" color={c.muted2}>requested</T>
                    : <Pressable accessibilityLabel={`Add ${u.full_name}`} onPress={() => add(u.id)} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.ink }}><T size={13} weight="bold" color={c.bg}>add</T></Pressable>}
                </Pressable>
              ))}
            </View>
          ) : <T size={14} color={c.muted2}>none of your contacts have added their number yet. check back as more friends join.</T>
        ) : null}
      </Sheet>
    </>
  );
}
