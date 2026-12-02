import Head from "expo-router/head";

const TITLE = "Rally · the campus app for events, clubs and friends";
const DESC = "Every event, club and friend at your school in one app. See what's on tonight, join clubs, find friends nearby and get student deals. Students only, with your school email. Open at RPI and NYU.";

/** Search and share tags for the front page, plus what search engines read about Rally itself. */
export function SiteHead() {
  const ld = [
    { "@context": "https://schema.org", "@type": "Organization", name: "Rally", legalName: "Sidetask LLC", url: "https://rallyu.app", logo: "https://rallyu.app/icon-512.png", email: "hello@rallyu.app",
      address: { "@type": "PostalAddress", streetAddress: "595 New Loudon Rd, Box 114", addressLocality: "Latham", addressRegion: "NY", postalCode: "12110", addressCountry: "US" } },
    { "@context": "https://schema.org", "@type": "WebSite", name: "Rally", url: "https://rallyu.app" },
    { "@context": "https://schema.org", "@type": "MobileApplication", name: "Rally", operatingSystem: "iOS, Android, Web", applicationCategory: "SocialNetworkingApplication", description: DESC, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, url: "https://rallyu.app" },
  ];
  return (
    <Head>
      <title>{TITLE}</title>
      <meta name="description" content={DESC} />
      <link rel="canonical" href="https://rallyu.app/" />
      <meta property="og:title" content={TITLE} />
      <meta property="og:description" content={DESC} />
      <meta property="og:url" content="https://rallyu.app/" />
      <meta property="og:image" content="https://rallyu.app/site/og.jpg" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:title" content={TITLE} />
      <meta name="twitter:description" content={DESC} />
      <meta name="twitter:image" content="https://rallyu.app/site/og.jpg" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </Head>
  );
}
