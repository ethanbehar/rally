// Parts of rally that are built and waiting (Jan 2): only the rally team can open them, from admin's "coming later". A page wrapped in
// this says so to anyone else who has its link.
import type { ComponentType } from "react";
import { Empty, Loading, Screen } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";

export const LATER: { title: string; to: string; icon: "home" | "star" | "rocket" }[] = [{ title: "housing", to: "/housing", icon: "home" }, { title: "campus wishlist", to: "/wishlist", icon: "star" }, { title: "your semester on rally", to: "/wrapped", icon: "rocket" }];
export const later = (title: string, Page: ComponentType) => function ComingLater() {
  const admin = useIsAdmin();
  if (admin.data) return <Page />;
  return <Screen title={title}>{admin.isLoading ? <Loading /> : <Empty title="this is coming later" sub="it isn't open yet" />}</Screen>;
};
