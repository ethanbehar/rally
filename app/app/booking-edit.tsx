// The rally team arranges a booking page for someone before sending them its claim link: the same full-screen editor
// they'll have. Once it's claimed it's theirs.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { BookingEditor } from "@/components/BookingEditor";
import { PagePeople } from "@/components/PagePeople";
import { useDraftSlots } from "@/components/BookingSlots";
import { useState } from "react";
import { BookingPage } from "@/components/BookingPage";
import { Button, Empty, Loading, Screen } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as claims from "@/lib/api/claims";

export default function BookingEdit() {
  const { id, school, view } = useLocalSearchParams<{ id: string; school: string; /** the page as people will see it, with an edit button */ view?: string }>(), [editing, setEditing] = useState(view !== "1");
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const slots = useDraftSlots();
  const q = useQuery({ queryKey: ["adminCreators", school, ""], queryFn: () => claims.adminCreators(school, "", null), enabled: !!school && !!admin.data });
  const b = q.data?.find((x) => x.id === id);
  if (admin.isLoading || q.isLoading) return <Screen title="edit page"><Loading /></Screen>;
  if (!admin.data) return <Screen title="edit page"><Empty title="the rally team only" /></Screen>;
  if (!b || b.state === "claimed") return <Screen title="edit page"><Empty title={b ? `${b.name} is theirs now` : "that page is gone"} /></Screen>;
  if (!editing) return <Screen title={b.name} width={0} pad={false} right={<Button small icon="edit" label="edit" onPress={() => setEditing(true)} />}><BookingPage b={b} slots={{ draft: true }} /></Screen>;
  return <BookingEditor draft="booking" title={b.name || "edit page"} b={b} handle={b.handle} namePh="dj maya" slots={slots} above={<PagePeople kind="creator" id={b.id} />} save={async (patch) => { await claims.adminCreatorSave(b.id, school, { name: b.name, ...patch }); await qc.invalidateQueries({ queryKey: ["adminCreators"] }); }} />;
}
