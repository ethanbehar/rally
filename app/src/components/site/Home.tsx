// On the phone apps the website's front page isn't used (they open on sign-in), so this is a plain hand-off.
import { Redirect } from "expo-router";
export default function SiteHome() { return <Redirect href="/sign-in" />; }
