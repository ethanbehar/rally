import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Root HTML for the website (static export).
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="description" content="Rally: events, orgs, friends and paid tasks at your school." />
        <meta name="apple-itunes-app" content="app-id=YOUR_APP_ID" />
        <meta name="theme-color" content="#faf6ee" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: "body{background:#faf6ee}@media (prefers-color-scheme: dark){body{background:#211a16}}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
