import * as Contacts from "expo-contacts";

export const canReadContacts = true;

/** Ask for the address book and return every phone number in it. Null when the person says no. */
export async function readContactNumbers(): Promise<string[] | null> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== "granted") return null;
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const out: string[] = [];
  for (const c of data) for (const p of c.phoneNumbers ?? []) if (p.number) out.push(p.number);
  return out;
}
