import { Block, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";

// Starter terms. Have a lawyer review before launch (payments, tasks and liability especially).
const S: [string, string][] = [
  ["who can use rally", "current students with a school email. one account per person. use your real name and a photo of yourself."],
  ["tasks", "tasks are agreements between two students. the poster's card is held when they post and charged when they confirm (or automatically 2 hours after the task is marked done). Rally doesn't employ either side. no rides, nothing illegal, nothing unsafe."],
  ["payouts", "cashing out requires the verified check and a connected bank account through Stripe."],
  ["community rules", "no harassment, hate, threats, scams, or pretending to be someone else. we remove content and accounts that break these rules."],
  ["your content", "you own what you post. you give Rally permission to show it to the people it's meant for."],
  ["changes", "we'll tell you in the app before these terms change in a way that matters."],
];

export default function Terms() {
  return (
    <SitePage title="terms of use" lead="the short version of the rules for using rally.">
      <T size={16.5} asis style={{ lineHeight: 25 }}>Rally is a service of Sidetask LLC (&quot;Rally&quot;, &quot;we&quot;). By using the Rally app or rallyu.app you agree to these terms.</T>
      {S.map(([h, b]) => <Block key={h} title={h}>{b}</Block>)}
      <T size={14} asis>Last updated November 2026 · Sidetask LLC, 595 New Loudon Rd, Box 114, Latham, NY 12110 · hello@rallyu.app</T>
    </SitePage>
  );
}
