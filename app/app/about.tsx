import { Address, Block, COMPANY, CONTACT, List, P, SitePage } from "@/components/Site";
import { Print, Tag } from "@/components/site/motion";

export default function About() {
  return (
    <SitePage title="about rally" says="we kept missing things." lead="so we made the thing that would have told us." tone="ox"
      desc="rally is made by two students, at RPI and NYU, who were tired of missing things on campus."
      pins={[
        { at: { left: "5%", bottom: "6%", width: "min(33%, 210px)" }, r: -6, dx: -70, dy: 30, dr: -16, body: <Print src="/demo/leaves.jpg" w={510} h={900} tape="a" /> },
        { at: { right: "3%", bottom: "13%", width: "min(40%, 240px)" }, r: 6, dx: 60, dy: -50, dr: 16, body: <Print src="/demo/sunset.jpg" w={675} h={900} tape="b" /> },
        { at: { right: "14%", bottom: "7%" }, r: -3, dx: 10, dy: 80, dr: 9, body: <Tag>troy, ny</Tag> },
      ]}>
      <Block title="how it started">
        <P>campus life is scattered. events live on flyers and in a dozen group chats. clubs run on spreadsheets. finding out what your friends are doing tonight takes six texts.</P>
        <P>rally puts it in one place, so showing up is easy.</P>
      </Block>
      <Block title="it's two of us">
        <P>Ethan is at Rensselaer. he makes the app and decides how it looks and feels.</P>
        <P>Cristina is at NYU. she looks after partnerships, operations and the people side.</P>
        <P>we each run rally on our own campus, and we answer {CONTACT} ourselves.</P>
      </Block>
      <Block title="who it's for">students, first. everyone on rally signed in with a school email, so the people you see are people on your campus.</Block>
      <Block title="things we decided early">
        <List items={["no ads, and we don't sell information about you.", "real names. the verified check means an ID was matched.", "your school doesn't read your chats."]} />
      </Block>
      <Block title="where we are">rally started at Rensselaer Polytechnic Institute in Troy, New York. it runs on the web today at rallyu.app, and the iPhone app is on its way. more schools will follow.</Block>
      <Block title="the paperwork">
        <P>rally is built, owned and operated by {COMPANY}, a company founded by students at Rensselaer Polytechnic Institute. this website, rallyu.app, is {COMPANY}'s official site for the rally app.</P>
        <Address />
      </Block>
    </SitePage>
  );
}
