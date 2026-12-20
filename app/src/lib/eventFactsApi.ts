// Fetches the public facts for an event (kept apart from eventFacts.ts so that file stays plain and testable).
import { supabase } from "./supabase";
import type { EventFacts } from "./eventFacts";

export async function publicEventFacts(key: string): Promise<EventFacts | null> {
  const { data, error } = await supabase.rpc("public_event_facts", { k: key });
  if (error) return null;
  return (data as EventFacts | null) ?? null;
}
