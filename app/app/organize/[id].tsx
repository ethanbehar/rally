// the old organizer dashboard. there's one dashboard for a club now (tasks, events, members, money, notes): the workspace
import { Redirect, useLocalSearchParams } from "expo-router";
export default function Organize() { const { id } = useLocalSearchParams<{ id: string }>(); return <Redirect href={`/org/workspace/${id}` as never} />; }
