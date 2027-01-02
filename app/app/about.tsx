import { Address, Block, COMPANY, CONTACT, List, P, SitePage } from "@/components/Site";
import { Platform } from "react-native";

// The two people, one card each. The picture is a strip of poses side by side (440x550 each) in public/site/about/, and
// it clicks through them like a flipbook. To change one: replace the strip and set `poses` to how many are in it.
// 0 = no picture, just the name and link.
const US = [
  { key: "ethan", name: "ethan", at: "RPI", poses: 6, ig: "ethan.behar",
    says: "when i was president of ski club, we had 250 members, and i spent more time making spreadsheets and beautifying our socials than i did actually building our community. that's when i decided something needs to be done." },
  { key: "cristina", name: "cristina", at: "NYU", poses: 3, ig: "cristina_gandolfo",
    says: "why are we still flyering on the walls in 2027? across being in a sorority and a dance team, it was hard for me to go out of my way to try and find things to do. if only there was a better way.." },
];
const CSS = `
.rs:has(.duo) .pagehead { padding-bottom: 210px; }
.duo { position: relative; z-index: 5; display: grid; gap: 40px; margin: -210px 0 84px; }
.duo .me { width: min(310px, 84%); padding: 13px 13px 20px; background: #fffdf6; color: var(--ink); box-shadow: 0 16px 34px rgba(35,18,8,.28), 0 1px 3px rgba(35,18,8,.2); transition: transform .5s cubic-bezier(.2,1.3,.35,1); }
.duo .me:nth-child(1) { transform: rotate(-4deg); margin-left: 8px; } .duo .me:nth-child(2) { transform: rotate(3.5deg); justify-self: end; }
.duo .bare { padding: 10px 18px 22px; }
.duo .me:active { transform: rotate(0deg) scale(1.02); }
@media (hover: hover) { .duo .me:hover { transform: rotate(0deg) scale(1.02); } }
.duo .flip { position: relative; aspect-ratio: 4 / 5; overflow: hidden; background: #e8dccb; }
.duo .flip img { display: block; height: 100%; width: calc(var(--n) * 100%); max-width: none; animation: duo-flip calc(var(--n) * .42s) steps(var(--n), jump-none) infinite alternate; }
@keyframes duo-flip { to { transform: translateX(calc(-100% + 100% / var(--n))); } }
.duo .nm { display: flex; align-items: baseline; justify-content: space-between; padding: 12px 4px 0; }
.duo .nm b { font-family: RallyHand, cursive; font-weight: 400; font-size: 38px; line-height: 1; } .duo .nm span { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 15px; color: #722C47; }
.rs .duo p { padding: 10px 4px 0; font-size: 17px; line-height: 1.45; }
.duo a { display: inline-block; padding: 12px 4px 0; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; text-decoration-thickness: 2px; text-underline-offset: 4px; }
@media (min-width: 800px) { .duo { grid-template-columns: repeat(2, minmax(0, 360px)); gap: 70px; justify-content: center; align-items: start; } .duo .me { width: 100%; } .duo .me:nth-child(2) { margin-top: 70px; justify-self: stretch; } }
`;

export default function About() {
  return (
    <SitePage title="about rally" says="hey, it's just us two" tone="ox" desc="rally is made by two students, Ethan at RPI and Cristina at NYU.">
      {Platform.OS === "web" ? (
        <>
          <style dangerouslySetInnerHTML={{ __html: CSS }} />
          <div className="duo">
            {US.map((u) => (
              <article key={u.key} className={`me${u.poses ? "" : " bare"}`}>
                {u.poses ? <div className="flip"><img src={`/site/about/${u.key}.jpg`} alt={`${u.name}, ${u.at}`} style={{ ["--n" as string]: u.poses }} /></div> : null}
                <div className="nm"><b>{u.name}</b><span>{u.at}</span></div>
                {u.says ? <p>{u.says}</p> : null}
                <a href={`https://www.instagram.com/${u.ig}/`} target="_blank" rel="noopener">@{u.ig}</a>
              </article>
            ))}
          </div>
        </>
      ) : US.map((u) => <Block key={u.key} title={`${u.name}, ${u.at}`}>{u.says || `@${u.ig}`}</Block>)}
      <Block title="something broken?">{`it's just us, so tell us. one of us reads everything sent to ${CONTACT}.`}</Block>
      <Block title="where it's at">we're starting at RPI and NYU in spring 2027. it works on the web right now, and the iPhone app is on its way.</Block>
      <Block title="some rules we have">
        <List items={["no ads, and we don't sell information about you.", "real names. the verified check means an ID was matched.", "your school doesn't read your chats."]} />
      </Block>
      <Block title="the boring part">
        <P>rally is built, owned and operated by {COMPANY}, a company founded by students at Rensselaer Polytechnic Institute. this website, rallyu.app, is {COMPANY}'s official site for the rally app.</P>
        <Address />
      </Block>
    </SitePage>
  );
}
