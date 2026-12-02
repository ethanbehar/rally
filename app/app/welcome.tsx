import SiteHome from "@/components/site/Home";
import Head from "expo-router/head";

/** The website's front page for signed-out visitors. */
export default function Welcome() {
  return (
    <>
      <Head>
        <title>rally · every flyer on campus, in one app</title>
        <meta name="description" content="Events, your clubs, friends nearby and student deals at your school. Students only, with your school email." />
        <meta property="og:title" content="rally · every flyer on campus, in one app" />
        <meta property="og:image" content="https://rallyu.app/site/flyer-ski.jpg" />
      </Head>
      <SiteHome />
    </>
  );
}
