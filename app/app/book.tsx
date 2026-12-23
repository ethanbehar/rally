// old "book someone" links: the makers are on /talent now, tutors sit with everyday help
import { Redirect, useLocalSearchParams } from "expo-router";

export default function BookSomeone() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <Redirect href={(kind === "tutor" ? "/services?cat=tutoring" : kind ? `/talent?kind=${kind}` : "/talent") as never} />;
}
