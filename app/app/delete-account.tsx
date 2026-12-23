import { Linking, Platform } from "react-native";
import { Block, CONTACT, COMPANY, P, SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";
import { T } from "@/components/ui";
import { openOutside } from "@/lib/outside";

// A page of its own for deleting a Rally account. Google Play asks for a web address where anyone can find out how
// to delete their account and data without installing the app; this is that address.
export default function DeleteAccount() {
  return (
    <SitePage small title="delete your account" says="leaving?" lead="how to delete your rally account, and what happens to your information." tone="kraft">
      <Block title="in the app">
        <P>open rally, go to you → settings → delete account, and confirm. it takes effect right away. if you have a paid task in progress, finish or cancel it first.</P>
      </Block>
      <Block title="without the app">
        <P>email {CONTACT} from the email address on your rally account and ask us to delete it. we'll confirm it's you by replying to that address, then delete the account within 30 days.</P>
        {Platform.OS === "web" ? <p><a href={`mailto:${CONTACT}?subject=Delete%20my%20rally%20account`}>email us</a></p> : <T size={15} weight="bold" onPress={() => Linking.openURL(`mailto:${CONTACT}?subject=Delete%20my%20rally%20account`)}>email us  ›</T>}
      </Block>
      <Block title="what is deleted">
        <P>your profile, photos, posts, comments, messages, stories, listings, services, places you checked in at, location, friends, org memberships, how you used the app, and the payment history rally holds are deleted.</P>
      </Block>
      <Block title="what is kept">
        <P>events and posts you made on behalf of an org stay with that org, without your name. reports you filed are kept without your name. totals we keep (like how many people used rally in a week) are just counts and say nothing about you. Stripe, which handles payments and identity checks for {COMPANY}, keeps its own records for as long as the law requires. copies in routine backups are removed as those backups expire.</P>
      </Block>
      {Platform.OS === "web" ? <p style={{ marginTop: 20 }}><Go to="/privacy" className="t">read the full privacy policy</Go></p> : <T size={15} weight="bold" onPress={() => openOutside("/privacy")}>read the full privacy policy  ›</T>}
    </SitePage>
  );
}
