import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { PostCard } from "@/components/FeedCards";
import { Comments } from "@/components/Comments";
import { Loading, Screen } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["post", id], queryFn: async () => (await supabase.from("posts").select("*, author:profiles(id, full_name, avatar_path), org:orgs(id, name, initials, logo_path, color, kind)").eq("id", id).single()).data });
  return (
    <Screen title="">
      {q.data ? <PostCard post={q.data} /> : <Loading />}
      <Comments type="post" id={id} />
    </Screen>
  );
}
