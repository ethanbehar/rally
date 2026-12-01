import { Block, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";

// Plain-language privacy policy. Have a lawyer review before launch; App Store requires a URL to this page.
const S: [string, string][] = [
  ["what we collect", "your school email, the name and photo you add, your class year and the profile details you choose to fill in. the events, posts, chats and tasks you create. your location, only if you turn it on. payment details are handled by Stripe, not stored by Rally."],
  ["how location works", "if you share your location, friends you choose can see where you are on the map. you can hide yourself anytime. locations older than 2 hours aren't shown, and turning sharing off deletes your last location."],
  ["verification", "the verified check uses Stripe Identity to match a selfie to your student ID. Rally receives only whether it matched and the name on the ID; Stripe handles the images under its own retention rules."],
  ["who sees what", "your profile is visible to students at your school. chats are visible only to the people in them. task details are visible to the school while open and only to the two people involved once claimed. anyone you block can't see your profile or message you."],
  ["what we don't do", "we don't sell your data. we don't show ads. your school does not get access to your chats."],
  ["deleting your account", "settings → delete account removes your profile, posts, chats and location right away. records of payments are kept as required by law."],
  ["contact", "questions: hello@rallyu.app"],
];

export default function Privacy() {
  return (
    <SitePage title="privacy policy" lead="what rally collects, who sees it, and how to delete it.">
      <T size={16.5} asis style={{ lineHeight: 25 }}>Rally is operated by Sidetask LLC (&quot;Rally&quot;, &quot;we&quot;). This policy covers the Rally app and rallyu.app.</T>
      {S.map(([h, b]) => <Block key={h} title={h}>{b}</Block>)}
      <T size={14} asis>Last updated November 2026 · Sidetask LLC, 595 New Loudon Rd, Box 114, Latham, NY 12110 · hello@rallyu.app</T>
    </SitePage>
  );
}
