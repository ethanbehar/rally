// rallyu.app/<school>/<handle>/e/<code>: a club's event, by the club's short link. The event's own code is what
// finds it (so it never breaks if the club changes its handle); this just opens the event's share page.
import { Redirect, useLocalSearchParams } from "expo-router";

export default function ClubEventLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={`/e/${code}` as never} />;
}
