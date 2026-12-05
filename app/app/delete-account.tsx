import { Linking } from "react-native";
import { router } from "expo-router";
import { Block, CONTACT, COMPANY, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { openOutside } from "@/lib/outside";

// A page of its own for deleting a Rally account. Google Play asks for a web address where anyone can find out how
// to delete their account and data without installing the app; this is that address.
export default function DeleteAccount() {
  return (
    <SitePage title="delete your account" lead="how to delete your rally account and what happens to your information.">
      <Block title="in the app">
        <T size={16.5} asis style={{ lineHeight: 25 }}>open Rally, go to you → settings → delete account, and confirm. it takes effect right away. if you have a paid task in progress, finish or cancel it first.</T>
      </Block>
      <Block title="without the app">
        <T size={16.5} asis style={{ lineHeight: 25 }}>email {CONTACT} from the email address on your Rally account and ask us to delete it. we'll confirm it's you by replying to that address, then delete the account within 30 days.</T>
        <T size={15} weight="bold" onPress={() => Linking.openURL(`mailto:${CONTACT}?subject=Delete%20my%20Rally%20account`)}>email us  ›</T>
      </Block>
      <Block title="what is deleted">
        <T size={16.5} asis style={{ lineHeight: 25 }}>your profile, photos, posts, comments, messages, stories, listings, services, places you checked in at, location, friends, org memberships, how you used the app, and the payment history Rally holds are deleted.</T>
      </Block>
      <Block title="what is kept">
        <T size={16.5} asis style={{ lineHeight: 25 }}>events and posts you made on behalf of an org stay with that org, without your name. reports you filed are kept without your name. totals we keep (like how many people used rally in a week) are just counts and say nothing about you. Stripe, which handles payments and identity checks for {COMPANY}, keeps its own records for as long as the law requires. copies in routine backups are removed as those backups expire.</T>
      </Block>
      <T size={15} weight="bold" onPress={() => openOutside("/privacy")}>read the full privacy policy  ›</T>
    </SitePage>
  );
}
