import { usePathname } from "expo-router";
import { useEffect } from "react";
import { FriendsBody } from "../../app/friends";
import { Sheet } from "./ui";
import { closeFriends, useFriendsPop } from "@/lib/friendsPop";

export function FriendsPop() {
  const on = useFriendsPop(), path = usePathname();
  useEffect(() => { closeFriends(); }, [path]);
  return <Sheet open={on} onClose={closeFriends} title="friends">{on ? <FriendsBody /> : null}</Sheet>;
}
