import { Block, CONTACT, P, SitePage } from "@/components/Site";

export default function Safety() {
  return (
    <SitePage small title="safety on rally" says="it's only students in here." lead="how we keep it that way, and what to do when something's off." tone="denim">
      <Block title="getting in">you sign in with a code sent to your school email address. no school address, no account.</Block>
      <Block title="the verified check">the check next to a name means that person scanned their student ID and took a selfie that matched it. it's required to cash out money and to start or run an org.</Block>
      <Block title="report and block, everywhere">every profile, event, post, pin and message can be reported, with a reason. a person reviews reports, usually within a day. blocking someone hides you from each other and stops their messages.</Block>
      <Block title="your location is yours">location is off until you turn it on. you choose whether friends or only specific groups can see you, you can hide in one tap, and locations older than two hours aren't shown. nobody is told which location groups they're in.</Block>
      <Block title="money is held, not handed over">when you post a paid task your card is authorized, not charged. the money moves only when you confirm the task was done, and you can dispute it if something went wrong. payments are processed by Stripe; rally never stores card numbers.</Block>
      <Block title="what isn't allowed">harassment, impersonating someone, selling anything illegal, and ride-for-hire posts. accounts that break the rules are paused or removed.</Block>
      <Block title="reach a person"><P>safety concern? email {CONTACT} and a real person answers. if someone is in danger, call campus public safety or 911 first.</P></Block>
    </SitePage>
  );
}
