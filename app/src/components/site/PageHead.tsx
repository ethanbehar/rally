import Head from "expo-router/head";

const SITE = "https://rallyu.app";

/** Every public page needs its own title, description and canonical link, or search engines treat it as thin. */
export function PageHead({ title, desc, path, noindex }: { title: string; desc?: string; path: string; noindex?: boolean }) {
  const t = title;   // the name is lowercase everywhere, titles too
  const full = /rally/i.test(t) ? t : `${t} · rally`;
  const url = SITE + (path === "/" ? "/" : path.replace(/\/$/, ""));
  return (
    <Head>
      <title>{full}</title>
      {desc ? <meta name="description" content={desc} /> : null}
      <link rel="canonical" href={url} />
      <meta property="og:title" content={full} />
      {desc ? <meta property="og:description" content={desc} /> : null}
      <meta property="og:url" content={url} />
      <meta property="og:image" content={`${SITE}/site/og.jpg`} />
      {noindex ? <meta name="robots" content="noindex" /> : null}
    </Head>
  );
}
