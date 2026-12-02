// Browsers mostly can't read contacts. Android Chrome has a picker; iPhone Safari has nothing.
const nav = typeof navigator !== "undefined" ? (navigator as any) : null;
export const canReadContacts = !!nav?.contacts?.select;

export async function readContactNumbers(): Promise<string[] | null> {
  if (!canReadContacts) return null;
  try {
    const picked = await nav.contacts.select(["tel"], { multiple: true });
    return (picked as { tel?: string[] }[]).flatMap((p) => p.tel ?? []);
  } catch { return null; }
}
