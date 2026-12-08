import { router } from "expo-router";
import { View } from "react-native";
import { ADDRESS, COMPANY, CONTACT, SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

// Rally's privacy policy. It follows the outline of the policy drafted by the founders, with every statement
// checked against what the app actually does: what it stores, who can read it, and which outside services it uses.
// If the app changes (a new provider, ads, analytics, a new kind of data), this page has to change with it.
// Not legal advice: have a lawyer read it before a wide launch.
type Part = string | string[];
const UPDATED = "December 8, 2026";

// The three things people ask first, set large above the policy. Each one is also stated in the sections below
// (short version, 1, 2, 3 and 4); if one stops being true, change both places.
const PROMISES: [string, string][] = [
  ["no outside analytics companies", "Rally keeps its own record of how the app is used. it stays in Rally's database and isn't sent to an analytics or advertising company."],
  ["no ads", "Rally doesn't show ads, and we don't use your information to show you ads."],
  ["never sold", "we don't sell your information or share it for targeted advertising."],
];

const SECTIONS: { title: string; parts: Part[] }[] = [
  { title: "the short version", parts: [[
    "we collect what you give us (your school email, your profile, what you post and send), your location if you turn it on, and basic information about your device.",
    "we don't sell your information. we don't show ads. we don't use advertising trackers or outside analytics companies.",
    "Rally keeps its own record of how the app is used (screens opened, features used, searches, errors) to fix problems, decide what to build, and personalize what you see.",
    "Rally is personalized: software, which may include AI, uses what you do here to choose what to show and suggest to you. your private chats aren't used for that.",
    "we do learn from how Rally is used, in combined form, to make it better, and we may share statistics that can't be tied to any one person.",
    "students at your school can see your profile and what you post. chats are seen by the people in them. friends you choose see your location, only while you share it.",
    "payments and identity checks are handled by Stripe. card numbers and ID photos never reach Rally.",
    "you can delete your account at any time in settings, and it takes effect right away.",
  ]] },
  { title: "1. what we collect", parts: [
    "information you give us:",
    [
      "your account: your school email address, and a personal email if you add one to keep your account after you graduate. you sign in with a one-time code, so there is no password.",
      "your profile: your name, and whichever of these you choose to add: a photo and banner, class year, major, pronouns, hometown, dorm, a short bio and your interests.",
      "what you post and do: events, posts, photos, comments, map pins, tasks, listings, reviews, photo of the week entries, drawings and the mark you leave on your school's wall, RSVPs and votes, the orgs you join and your roles in them, classes and busy times you add, places you save, and your friends and groups.",
      "messages: what you send in chats with people and orgs, including photos.",
      "plans and asks: plans you make or are asked along to and your answer (in or can't), and asks in a chat with who has answered done, can't or replied.",
      "campus life: the regular spots you list, shoutouts you write and the hearts you give, things you offer or ask to borrow, photos and captions you add to a school album, traditions you mark done, golden egg stickers you scan, games you play in a chat, and the ride you pick for your profile picture.",
      "what you send us: emails to support, and reports you file about content or people.",
      "your student id number, only if you choose to pay an org through your school account (the bursar at RPI). it's saved so you don't retype it. the only people who see it are the officers of an org you agreed to be charged by, on the sheet they send to the school's office. you can change it whenever you pay, and it's deleted with your account.",
      "if you aren't signed in: a question you send through \"ask a student\", with the name you type.",
    ],
    "location, only if you turn it on. Rally uses your precise location to put you on the map for the friends you choose and to show what's near you. if you allow \"Always\", this continues while the app is closed. we keep only your latest position, not a history of where you've been, and it stops being shown two hours after it was last updated. you can limit who sees you to certain groups, share for a set time, or turn it off, which hides you immediately. a pin you drop is saved with the spot where you dropped it.",
    "payments and identity. Stripe processes payments, payouts and the verified check. Stripe collects your card or bank details and, for the verified check, a photo of your ID and a selfie, which it compares using face-matching technology under its own privacy policy (stripe.com/privacy). Rally receives only what it needs: whether a payment or payout went through, the amount, a reference number, whether your check passed, and the name on your ID.",
    "collected automatically: your device type, operating system and app version, your IP address and the time of each request (in the server logs our hosting providers keep), and a notification token if you allow notifications. the app also stores things on your own device so it works: your sign-in, your settings, drafts, and a copy of recent content so it opens quickly.",
    "how you use Rally: which screens you open and when, which features you use (for example that you saved an event or sent a message, never what the message says), what you type into search, and errors or crashes with the technical details needed to fix them. this is recorded with your account by Rally itself and kept in our own database for up to thirteen months. it is not sent to an analytics or advertising company, and we don't use it to follow you outside Rally.",
    "your interests: from the orgs you join, the events you save or go to, the interests you list and what you search for, Rally works out which kinds of things you're into and uses that, along with when your schedule says you're free, to choose what to show you first. you can see it in settings under \"what rally thinks you like\". it isn't shown to other students and it isn't sold.",
    "camera, photos and videos: only the photos and videos you take or pick in Rally.",
    "invite links: your personal link records who joined Rally or a school's list through it, so we can count it and recognize founding members. the people you bring see none of your details.",
    "the waitlist: if your school isn't on Rally yet and you join its list, we keep your school email, when you joined, whether you shared the list, and anything you write if you offer to be a campus rep. we use it to count interest, decide where to open next, and email you when Rally opens at your school. ask us to remove it any time.",
    "check-ins around town: the place, what you did there, and any photo or line you add. if you tap \"use my location to verify\", your location is used once to confirm you were near the place and isn't stored.",
    "recs and thumbs up: the songs, places, orders, classes and other things you put on your profile, and the places you give a thumbs up. people at your school can see your recs on your profile, and friends can see which places you like.",
    "contacts, only if you choose to find friends from them. your phone turns each phone number into a one-way code before anything is sent. Rally compares those codes with people at your school who added their own number, shows you the matches, and does not keep your contacts or their codes. nobody in your contacts is messaged or invited.",
    "club invites by email: an officer of a club can enter members' school emails to invite them. if yours is entered and you aren't on Rally yet, we keep that email with the club it was entered for, send one invite to it, and add you to the club if you sign up with it. we don't use it for anything else, and you can ask us to remove it at hello@rallyu.app.",
    "deal check-ins: when you show your student card for a deal and later tell us whether it worked, we keep your answer to keep the list accurate.",
    "your phone number, only if you add it so friends can find you. Rally keeps a one-way code made from the number, not the number itself. it isn't shown on your profile, and you can remove it at any time.",
    "calendar, only if you link it. Rally adds events you save to a calendar called Rally on your phone, and reads the start and end times of your next seven days so your week shows when you're busy. the names, places and guests of your calendar events are never sent to Rally. unlinking removes the busy times and the Rally calendar.",
    "what we don't collect: your microphone or text messages, and we don't ask for your race, ethnicity, religion, health, or sexual orientation. please don't put information like that about yourself or anyone else in your profile unless you want other students to see it.",
  ] },
  { title: "2. how we use it", parts: [[
    "to run Rally: your account, the feed, the map, chats, orgs, tasks and payments.",
    "to keep Rally students-only, by confirming your school email.",
    "to personalize Rally for you. Rally builds a picture of what you're into and when you're free from your profile, the orgs you join, the events you save or go to, what you search for, how you use the app, and your schedule, contacts and calendar if you connect them. we use it to decide which events, orgs, people, tasks and deals to show or suggest to you and in what order. personalization changes what you see first; it doesn't hide your school's public posts from you.",
    "automated systems and AI. the personalization above is done by software, not by people reading your activity. it may use machine-learning and AI models, run by us or by providers working for us under contracts that don't let them use your information for their own purposes or to train their models. we don't use the contents of your private chats to personalize Rally or to train AI. we don't use automated systems to make decisions about you that have legal or similarly serious effects, such as access to housing, jobs, credit or education.",
    "to send notifications and emails about your account and activity, such as sign-in codes, messages, and task updates. we don't send marketing email; if that ever changes, every one will have a way to unsubscribe.",
    "to keep people safe: checking what's posted automatically, reviewing reports, enforcing blocks and our rules, and preventing fraud.",
    "to answer you when you contact us and to fix problems.",
    "to understand what students want from Rally and from campus: which kinds of events, orgs and features get used, in combined form, so we can improve Rally and decide what to build.",
    "to meet our legal obligations.",
  ],
    "we don't use your information to show you ads, and we don't sell it. if Rally adds a feature that uses AI in a new way, such as reading a photo you upload, we'll say so in the app where you use it and update this policy.",
  ] },
  { title: "3. who sees your information", parts: [
    "other students:",
    [
      "your profile is visible to students at your school. in settings you can limit your major, hometown, interests and orgs to friends only.",
      "events, posts, pins, listings and open tasks are visible to students at your school. once a task is claimed, its details and chat are between the two people involved.",
      "plans are visible to the people you ask (or all your friends, if you open it to them), and to whoever is in. your regular spots are shown to friends who list the same place. shoutouts, borrow posts, album photos and the wall are visible to students at your school, with your name. who has answered an ask is visible to everyone in that chat.",
      "chats are visible to the people in them. if someone reports a message, or a message in a group chat is flagged by automatic moderation, the people who review reports for Rally can see it.",
      "an org's officers can see its members, who checked in to its events, who has paid dues and tickets and how (and your student id number if you agreed to a school-account charge), and messages sent to the org.",
      "anyone you block can't see your profile or message you.",
      "a public link to an event or an org's page can be opened by anyone who has it. it shows the event and who is hosting it.",
    ],
    "companies that help us run Rally, which may only use your information to provide their service to us:",
    [
      "Supabase: our database, sign-in and file storage.",
      "Vercel: hosting for rallyu.app.",
      "Stripe: payments, payouts and identity checks.",
      "Resend: sending sign-in emails.",
      "Expo, Apple and Google: delivering push notifications.",
      "Apple's music search: when you add a song to your profile, the words you type are sent to Apple to find the song and its cover. your account isn't sent with it.",
      "map providers (Apple Maps in the iPhone app, Google Maps in the Android app, OpenStreetMap on the web): they receive the area of the map you're looking at and your IP address, not your account.",
      "Cloudflare: delivers the map software to the web app, and sees your IP address when it does.",
      "OpenAI's moderation service: what you post where others can see it (posts, comments, events, tasks, pins, stories, listings, messages in group chats and org channels, profile photos and bios) is checked automatically for things like harassment, threats and explicit content. one-to-one messages aren't sent. OpenAI doesn't use it to train its models.",
    ],
    "statistics that don't identify anyone: we may share numbers and trends that have been combined so they can't be tied to a person, such as how many students went to events in a week or which kinds of events are most popular, with schools, orgs and partners. we keep that information in combined form and don't try to work out who is behind it, and we require the same of anyone we share it with.",
    "your school: apart from combined statistics like those, your school does not get access to your account, your chats or your location. official school offices on Rally see only what any org sees about its own members and events. if that ever changes, we'll update this policy and tell you in the app first.",
    "the law and safety: we may disclose information when the law requires it, in response to a valid legal request, or when it's needed to protect someone's safety or to enforce our terms.",
    "a change of ownership: if Sidetask LLC is merged, sold or financed, your information may be transferred as part of that, under this policy.",
    "we do not sell your personal information, and we do not share it for targeted advertising. we have not done either in the past twelve months.",
  ] },
  { title: "4. cookies and tracking", parts: [
    "Rally keeps your sign-in and preferences in your browser's or phone's storage so the app works. we don't use advertising cookies, third-party analytics, or anything that follows you across other sites and apps. the usage record described in section 1 is Rally's own and stays inside Rally. because there is no tracking or sale to opt out of, signals like Do Not Track and Global Privacy Control don't change how Rally behaves.",
  ] },
  { title: "5. how long we keep it", parts: [[
    "we keep your information while you have an account.",
    "location: only your latest position, hidden after two hours without an update.",
    "pins and other timed posts come down when they expire.",
    "when you delete your account, your profile, posts, messages, location and the payment history Rally holds are deleted right away. reports you filed are kept without your name. copies in routine backups are removed as those backups expire.",
    "Stripe keeps its own payment and identity records for as long as the law requires, under its privacy policy.",
  ]] },
  { title: "6. how we protect it", parts: [
    "everything travels over an encrypted connection. the database enforces who can read what, so one student's app cannot request another's private data, and only the founders can access the systems behind Rally. no service can promise perfect security; if you think your account has been misused, email us and we'll act on it.",
  ] },
  { title: "7. age", parts: [
    "Rally is for college students who are 18 or older. we don't knowingly collect information from anyone under 18. if we learn that we have, we'll close the account and delete the information. if you believe someone under 18 is using Rally, email us.",
  ] },
  { title: "8. your choices and rights", parts: [[
    "edit your profile and privacy settings at any time in settings.",
    "turn location sharing, notifications, contacts and calendar access on or off in Rally or in your phone's settings.",
    "block or report anyone.",
    "delete your account in settings → delete account, or by emailing us from your account's email address.",
    "ask us for a copy of your information, or to correct something you can't change yourself, by emailing us.",
  ],
    "depending on the US state you live in, privacy law may give you the right to know what we hold about you, to get a copy, to correct it, to delete it, and to opt out of the sale of personal information, targeted advertising, and profiling used for decisions with legal or similarly serious effects. Rally does none of those three. the personalization described in section 2 is not used for decisions like that; if you'd like it limited for your account, email us and we will. to use any of these rights, email us from your account's email address so we can confirm it's you. we'll answer within 45 days, and we won't treat you differently for asking. someone you authorize in writing can ask on your behalf. if we turn a request down, you can appeal by replying to our answer, and if the appeal is denied you can contact your state's attorney general.",
    "for those laws, the kinds of personal information we collect are: identifiers (name, email, IP address, and a one-way code of your phone number if you add it); profile details you add, which can include pronouns; education information (your school, class year and major); records of tasks and payments; precise location while you share it; photos and other content you post; messages; and activity in the app. precise location, your sign-in, and the contents of your messages count as sensitive under some laws; we use them only to provide the features you're using.",
  ] },
  { title: "9. where it's processed", parts: [
    "Rally is run from the United States for students at US schools, and your information is processed in the United States and wherever our providers operate.",
  ] },
  { title: "10. changes to this policy", parts: [
    "if we change this policy we'll update the date at the top. if a change matters to how your information is used, we'll tell you in the app before it takes effect.",
  ] },
];

export default function Privacy() {
  const c = useColors();
  const body = { lineHeight: 25 } as const;
  return (
    <SitePage title="privacy policy" lead="what rally collects, who sees it, and how to delete it.">
      <View style={{ gap: 6 }}>
        <T size={14} weight="bold" color={c.muted2} asis>last updated {UPDATED}</T>
        <T size={16.5} color={c.muted2} asis style={body}>
          this policy explains what {COMPANY} ("Rally", "we") collects when you use the Rally app and rallyu.app, why, who can see it, and the choices you have. if you don't agree with it, please don't use Rally. questions: {CONTACT}.
        </T>
      </View>
      <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, borderRadius: 18, padding: 20, gap: 14 }}>
        {PROMISES.map(([big, small]) => (
          <View key={big} style={{ gap: 2 }}>
            <T size={22} weight="display" style={{ lineHeight: 27 }}>{big}</T>
            <T size={15.5} color={c.muted2} asis style={{ lineHeight: 22 }}>{small}</T>
          </View>
        ))}
      </View>
      {SECTIONS.map((s) => (
        <View key={s.title} style={{ gap: 10 }}>
          <T size={24} weight="display">{s.title}</T>
          {s.parts.map((p, i) => typeof p === "string"
            ? <T key={i} size={16.5} color={c.muted2} asis style={body}>{p}</T>
            : (
              <View key={i} style={{ gap: 8 }}>
                {p.map((li, j) => (
                  <View key={j} style={{ flexDirection: "row", gap: 10, paddingLeft: 4 }}>
                    <T size={16.5} color={c.roseInk} asis style={body}>•</T>
                    <T size={16.5} color={c.muted2} asis style={[body, { flex: 1 }]}>{li}</T>
                  </View>
                ))}
              </View>
            ))}
        </View>
      ))}
      <View style={{ gap: 10 }}>
        <T size={24} weight="display">11. contact us</T>
        <T size={16.5} color={c.muted2} asis style={body}>email {CONTACT}, or write to:{"\n"}{COMPANY}{"\n"}{ADDRESS.join(", ")}</T>
        <T size={15} weight="bold" onPress={() => router.push("/delete-account")}>how to delete your account  ›</T>
      </View>
    </SitePage>
  );
}
