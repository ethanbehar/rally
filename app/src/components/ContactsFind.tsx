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
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="people" size={19} /></View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold">find friends from your contacts</T>
          <T size={12.5} color={c.muted2}>see who you already know on rally</T>
        </View>
        <Icon name="chevron" size={16} color={c.muted2} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="find friends from your contacts" sub="numbers are scrambled on your phone and never stored">
        <T size={13.5} color={c.muted2}>rally turns each number into a code before it leaves your phone, checks it against people at your school, and throws it away. nobody is texted or invited.</T>
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>your number</T>
          {has.data ? (
            <Row gap={10} style={{ alignItems: "center" }}>
              <T size={14} style={{ flex: 1 }}>friends who have your number can find you</T>
              <Pressable onPress={forget}><T size={13} weight="bold" color={c.muted2}>remove</T></Pressable>
            </Row>
          ) : (
            <>
              <Field value={num} onChangeText={setNum} placeholder="(518) 555-0123" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
              <Button kind="soft" label="let friends find me" loading={busy && !!num} onPress={saveNum} />
              <T size={12} color={c.muted2}>optional. it isn't shown on your profile.</T>
            </>
          )}
        </View>
        {canReadContacts ? <Button label={found ? "check again" : "check my contacts"} loading={busy && !num} onPress={check} />
          : <T size={13.5} color={c.muted2}>checking your contacts works in the rally app from the app store. you can still add your number here so friends find you.</T>}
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
