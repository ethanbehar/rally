// The rally team arranges a booking page for someone before sending them its claim link: the same full-screen editor
// they'll have. Once it's claimed it's theirs.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { BookingEditor } from "@/components/BookingEditor";
import { PageShare } from "@/components/PageShare";
import { useDraftSlots } from "@/components/BookingSlots";
import { useState } from "react";
import { BookingPage } from "@/components/BookingPage";
import { Button, Empty, Loading, Row, Screen } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as claims from "@/lib/api/claims";

export default function BookingEdit() {
  const { id, school, view } = useLocalSearchParams<{ id: string; school: string; /** the page as people will see it, with an edit button */ view?: string }>(), [editing, setEditing] = useState(view !== "1");
  const [sharing, setSharing] = useState(false);
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const slots = useDraftSlots();
  const q = useQuery({ queryKey: ["adminCreators", school, ""], queryFn: () => claims.adminCreators(school, "", null), enabled: !!school && !!admin.data });
  const b = q.data?.find((x) => x.id === id);
  if (admin.isLoading || q.isLoading) return <Screen title="edit page"><Loading /></Screen>;
  if (!admin.data) return <Screen title="edit page"><Empty title="the rally team only" /></Screen>;
  if (!b || b.state === "claimed") return <Screen title="edit page"><Empty title={b ? `${b.name} is theirs now` : "that page is gone"} /></Screen>;
  const share = <PageShare open={sharing} onClose={() => setSharing(false)} kind="creator" id={b.id} name={b.name} handle={b.handle} as="team" />;
  if (!editing) return <Screen title={b.name} width={0} pad={false} right={<Row gap={6}><Button small kind="soft" icon="link" label="claim link" onPress={() => setSharing(true)} /><Button small icon="edit" label="edit" onPress={() => setEditing(true)} /></Row>}><BookingPage b={b} slots={{ draft: true }} />{share}</Screen>;
  return <>{share}<BookingEditor onShare={() => setSharing(true)} shareLabel="claim link" draft="booking" title={b.name || "edit page"} b={b} handle={b.handle} namePh="dj maya" slots={slots} save={async (patch) => { await claims.adminCreatorSave(b.id, school, { name: b.name, ...patch }); await qc.invalidateQueries({ queryKey: ["adminCreators"] }); }} /></>;
}
