import { ADDRESS, Block, COMPANY, CONTACT, P, SitePage } from "@/components/Site";
import { T } from "@/components/ui";

export default function About() {
  return (
    <SitePage title="about rally" lead="built by students who were tired of missing things.">
      <Block title="why we made it">campus life is scattered. events live on flyers and in a dozen group chats, clubs run on spreadsheets, and finding out what your friends are doing tonight takes six texts. rally puts it in one place, so showing up is easy.</Block>
      <Block title="who it's for">students, first. everyone on rally signed in with a school email, so the people you see are people on your campus. student organizations and campus offices get tools to run events and keep members in the loop.</Block>
      <Block title="where we are">rally started at Rensselaer Polytechnic Institute in Troy, New York. it runs on the web today at rallyu.app, and the iPhone app is on its way. more schools will follow.</Block>
      <Block title="who's behind it">
        <P>two students. Ethan, at Rensselaer, looks after the app and how it looks and feels. Cristina, at NYU, looks after partnerships, operations and the people side. each of us runs rally on our own campus, and we answer hello@rallyu.app ourselves.</P>
      </Block>
      <Block title="what we believe">
        <P>your data isn't the product: no ads, and we don't sell information about you.</P>
        <P>real names, real people: you use the name people know you by, and the verified check means an ID was matched.</P>
        <P>your school doesn't read your chats.</P>
      </Block>
      <Block title="the company">
        <T size={16.5} asis style={{ lineHeight: 25 }}>Rally is built, owned and operated by {COMPANY}, a company founded by students at Rensselaer Polytechnic Institute. This website, rallyu.app, is {COMPANY}'s official site for the Rally app.</T>
        <T size={15} asis style={{ lineHeight: 23 }}>{COMPANY}{"\n"}{ADDRESS.join("\n")}</T>
      </Block>
      <Block title="get in touch"><P>questions, ideas, or want rally at your school? write to {CONTACT}.</P></Block>
    </SitePage>
  );
}
