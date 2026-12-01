import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Root HTML for the website (static export).
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Rally" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <title>Rally by Sidetask LLC · everything happening on campus</title>
        <meta name="author" content="Sidetask LLC" />
        <meta name="description" content="Rally, by Sidetask LLC, is the campus app for events, student orgs, friends on the map and paid tasks. Made for students, by students. Live at RPI." />
        <meta property="og:title" content="Rally · everything happening on campus" />
        <meta property="og:description" content="Events, your orgs and their chats, friends on the map, and paid tasks from students nearby." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://rallyu.app" />
        <meta name="theme-color" content="#faf6ee" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: "body{background:#faf6ee}@media (prefers-color-scheme: dark){body{background:#211a16}}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
