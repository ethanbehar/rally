import { Redirect } from "expo-router";
import { useEffect } from "react";
import { setCommunityMode } from "@/lib/community";

/** Old link to the community preview: switch the app over to it and land on home. */
export default function CommunityLink() {
  useEffect(() => { setCommunityMode(true); }, []);
  return <Redirect href="/" />;
}
