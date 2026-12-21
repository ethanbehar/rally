import { View } from "react-native";
import { SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

// Written to match how Rally works today. Have a lawyer review before launch, especially
// sections 6 (tasks and payments), 12 (liability) and 13 (disputes).
// If the app changes (fees, new paid features, ads, AI features), this page has to change with it.
const UPDATED = "December 21, 2026";
const COMPANY = "Sidetask LLC";
const ADDRESS = "595 New Loudon Rd, Box 114, Latham, NY 12110";
const CONTACT = "hello@rallyu.app";

const SECTIONS: { title: string; parts: string[] }[] = [
  { title: "the short version", parts: [
    "rally is for college students who are 18 or older. be yourself and be decent to each other.",
    "you own what you post. we can remove content and accounts that break the rules.",
    "tasks and payments are between students. rally connects you and Stripe moves the money; rally isn't anyone's employer.",
    "rally is provided as it is. use your own judgment about who you meet and what you agree to do.",
  ] },
  { title: "1. who can use rally", parts: [
    "you must be at least 18 and a current student at a school rally supports, signing in with your own school email. graduates can keep their account by adding a personal email before their school email closes. school offices and student organizations can run org accounts through their members.",
    "one account per person. use your real name and, if you add a photo, a photo of you. don't share your account or sign-in codes, and tell us at " + CONTACT + " if you think someone else has used your account. you're responsible for what happens on it.",
  ] },
  { title: "2. your content", parts: [
    "you own what you post, send and upload: posts, events, photos, videos, messages, listings, reviews and the rest.",
    "you give rally permission to store, display, format and deliver that content to the people it's meant for, on rally and on its website, for as long as it's on rally. that permission is worldwide, free and not exclusive, and it ends when you delete the content or your account, apart from routine backups and anything other people already saved or we must keep by law.",
    "photo of the week: if you enter a photo, you agree it can be shown to your school on the home screen with your name, voted on by other students, and kept in that week's results.",
    "only post what you have the right to post. don't post other people's private information, or photos or videos of people who wouldn't want them shared.",
    "if you send us ideas or feedback, we can use them without owing you anything.",
  ] },
  { title: "3. community rules", parts: [
    "there is no tolerance on rally for objectionable content or abusive behavior. you agree not to post or do any of the following:",
    "harassment, bullying, threats, hate, or content that targets someone for who they are.",
    "sexual content involving anyone under 18, sexual content shared without consent, or sexually explicit content in public parts of rally.",
    "pretending to be someone else, or making an org look official when it isn't.",
    "scams, spam, fake reviews, or misleading listings, tasks or deals.",
    "anything illegal, including selling alcohol, drugs, weapons, fake IDs, or academic cheating such as taking a test or writing graded work for someone.",
    "sharing someone's location, address, schedule or other private details without their permission.",
    "collecting other students' information, scraping rally, running bots, or trying to get around blocks, limits or security.",
    "hazing, or pressuring anyone into anything unsafe.",
  ] },
  { title: "4. reporting and moderation", parts: [
    "you can report any post, message, profile, event, task or org from inside rally, and block anyone. blocking stops them from messaging you and hides you from each other.",
    "we review reports and aim to act within 24 hours. we can remove content, limit features, pause or close accounts, and tell a school or law enforcement when we believe someone is in danger or the law requires it. we may also act on our own without a report.",
    "we don't screen everything before it's posted and can't promise rally is free of content you'll dislike. if we get a decision wrong, write to " + CONTACT + " and a person will look again.",
  ] },
  { title: "5. orgs, events and dues", parts: [
    "orgs are run by their officers, not by rally. officers are responsible for their org's page, posts, events, member list and dues, and for following their school's rules.",
    "events are hosted by the people or orgs that post them. rally doesn't run, supervise or insure events. check details with the host, and use your own judgment about where you go and who you go with.",
    "dues and other payments to an org go to that org. questions and refunds are between you and the org.",
  ] },
  { title: "6. tasks, services and payments", parts: [
    "tasks and services are agreements between two students. rally is a place to find each other and a way to pay. rally is not a party to the agreement, doesn't employ or supervise either person, doesn't check anyone's skills, and doesn't guarantee the work, the person, or that a task gets claimed or finished.",
    "if you take on tasks you do so as an independent person, not as rally's employee or contractor. you're responsible for doing the work safely and legally and for any taxes on what you earn.",
    "not allowed as tasks: rides for pay, anything illegal or unsafe, anything involving alcohol, drugs or weapons, academic cheating, and anything that requires a license you don't have.",
    "how payment works: when you post a paid task, your card is authorized for the amount. you're charged when you confirm the work is done, or automatically two hours after the other person marks it done if you haven't responded. if you cancel before someone starts, the hold is released.",
    "fees: when you post a paid task you pay a service fee of 10% of the task's pay plus $1, shown before you post, on top of what the other person earns. the person doing the task keeps the full pay. cashing out is free at $25 or more and costs $2 below that; the least you can cash out is $5. an instant payout costs a further 1.5% (at least 25 cents). if a task is cancelled before anyone claims it, the pay and the fee both go back to you.",
    "if something goes wrong during a task (something is damaged, lost, late or not done as agreed), that is between the two students. the person who caused the damage or loss is responsible for it, the same as if you had arranged it without rally. rally doesn't insure tasks, doesn't cover damage, injury or loss, and isn't responsible for either person's property. don't hand over anything you couldn't afford to lose, and agree in the task chat on anything valuable before starting. you can report a problem from the task and we may refund the pay, hold a payout or close an account, but we don't decide who owes whom for damage.",
    "payments, payouts and identity checks are handled by Stripe. by paying or getting paid on rally you also agree to Stripe's terms (stripe.com/legal). cashing out requires the verified check and a connected bank account. any fee, such as for an instant payout, is shown before you confirm it.",
    "problems: if a task goes wrong, use the dispute option on the task before the payment goes through, which is up to two hours after it's marked done. after that, write to " + CONTACT + ". we'll look at what both sides say and may release, hold or return the payment. our decision covers the payment on rally only; it doesn't stop either of you from sorting things out another way. except where the law requires or we decide a refund is fair, payments are final.",
    "chargebacks and fraud: we can hold or reverse payouts, and pause accounts, when a payment is disputed with a bank or looks fraudulent.",
    "swap and marketplace listings: buying, selling and trading items is between the two of you. meet somewhere public on campus.",
  ] },
  { title: "7. deals from local businesses", parts: [
    "deals come from the businesses that offer them. the business decides the terms and whether to honor a deal. rally isn't responsible for the goods or services you get.",
  ] },
  { title: "8. location and meeting people", parts: [
    "location sharing is off until you turn it on, and you choose who sees you. be thoughtful about who that is. you can stop sharing at any time.",
    "rally verifies school emails, not people's character. meeting someone from rally is your decision. meet in public places, tell a friend, and call campus safety or 911 in an emergency. rally is not an emergency service.",
  ] },
  { title: "9. how rally chooses what you see", parts: [
    "rally uses software, which may include AI, to decide what to show and suggest to you based on what you do in the app. the privacy policy at rallyu.app/privacy explains what's collected and how it's used, and it's part of these terms.",
  ] },
  { title: "10. the app and our rights in it", parts: [
    "rally, its name, design, duck and code belong to " + COMPANY + ". we give you a personal, non-transferable permission to use the app and website for their intended purpose. don't copy, resell, reverse engineer or build a competing product from them.",
    "we change rally often. features may be added, changed or removed, and we may limit or end the service, or parts of it, at any time. we'll try to give notice when a change matters.",
    "rally relies on other companies' services, such as Stripe for payments and Apple and Google for maps and notifications. their terms apply to those parts.",
  ] },
  { title: "11. ending your account", parts: [
    "you can delete your account at any time in settings, or at rallyu.app/delete-account.",
    "we can pause or close an account that breaks these terms, puts others at risk, or has been inactive for a long time. where we can, we'll tell you why. money you've earned and are entitled to will still be paid out unless it's tied to fraud or a dispute.",
    "sections that by their nature should continue after an account ends (such as your content permission for what others already saved, payments owed, liability and disputes) continue.",
  ] },
  { title: "12. disclaimers and limits on liability", parts: [
    "rally is provided \"as is\" and \"as available\", without warranties of any kind, to the fullest extent the law allows. we don't promise it will always be available, accurate, secure or free of errors, or that information posted by students, orgs or businesses is correct.",
    "rally is not responsible for what other people do, on or off rally: what users post, how they behave, what happens at events, in tasks, in trades or when you meet.",
    "to the fullest extent the law allows, " + COMPANY + " and the people who work on rally won't be liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, data or goodwill. our total liability for any claim about rally is limited to the greater of $100 or the amount you paid rally (not other users) in the twelve months before the claim.",
    "some states don't allow some of these limits, so parts of this section may not apply to you. nothing here limits liability that can't be limited by law.",
    "if someone brings a claim against us because of what you posted or did on rally, or because you broke these terms or the law, you agree to cover our reasonable costs and losses from that claim.",
  ] },
  { title: "13. disputes and governing law", parts: [
    "talk to us first: write to " + CONTACT + " and we'll try to resolve it within 30 days.",
    "these terms are governed by the laws of the State of New York, without regard to its conflict-of-law rules. disputes that can't be resolved informally will be brought in the state or federal courts located in Albany County, New York, and you and rally agree to those courts, except that either of us can use small claims court where it applies. you can bring claims only on your own behalf, not as part of a class action, where the law allows that limit.",
  ] },
  { title: "14. app stores", parts: [
    "if you got rally from Apple's App Store or Google Play: these terms are between you and " + COMPANY + ", not Apple or Google. Apple and Google aren't responsible for the app, its content, support, or any claims about it, including product liability, legal compliance or intellectual property claims. you must follow the store's own terms when you use the app. Apple and its subsidiaries are third-party beneficiaries of these terms and can enforce them against you as they relate to the iOS app. if the app fails to meet any warranty that applies, you can tell Apple and Apple will refund the purchase price, if any; Apple has no other warranty obligation.",
    "you confirm you're not located in a country under a US government embargo and aren't on a US government list of prohibited or restricted parties.",
  ] },
  { title: "15. changes to these terms", parts: [
    "if we change these terms we'll update the date at the top. if a change matters, we'll tell you in the app before it takes effect. if you keep using rally after that, you accept the new terms. if you don't agree, stop using rally and delete your account.",
    "if part of these terms can't be enforced, the rest still applies. if we don't enforce something right away, we haven't given up the right to. these terms and the privacy policy are the whole agreement between you and rally about the service.",
  ] },
  { title: "16. contact", parts: [
    COMPANY + ", " + ADDRESS + " · " + CONTACT,
  ] },
];

export default function Terms() {
  const c = useColors();
  const body = { lineHeight: 25 } as const;
  return (
    <SitePage title="terms of use" lead="the rules for using rally.">
      <View style={{ gap: 6 }}>
        <T size={14} weight="bold" color={c.muted2} asis>last updated {UPDATED}</T>
        <T size={16.5} color={c.muted2} asis style={body}>
          rally is a service of {COMPANY} ("rally", "we"). by creating an account or using the rally app or rallyu.app, you agree to these terms and to the privacy policy. if you don't agree, please don't use rally.
        </T>
      </View>
      {SECTIONS.map((s) => (
        <View key={s.title} style={{ gap: 8 }}>
          <T size={24} weight="display" asis>{s.title}</T>
          {s.parts.map((p, i) => <T key={i} size={16.5} color={c.muted2} asis style={body}>{p}</T>)}
        </View>
      ))}
    </SitePage>
  );
}
