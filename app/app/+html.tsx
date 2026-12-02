import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

// Small touches the prototype has everywhere: no grey tap flash, things dim a little under the finger,
// round-ended icon strokes, no focus rings on fields, no scrollbars on touch screens.
const CSS = [
  "body{background:#faf6ee;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;overscroll-behavior-y:none}",
  "*{-webkit-tap-highlight-color:transparent}",
  // phones must not enlarge text on their own: it breaks every measured layout
  "html,body,body *{-webkit-text-size-adjust:100%;text-size-adjust:100%}",
  // no pinch or double-tap zoom anywhere: the app is one fixed screen, like a native one
  "html,body{touch-action:pan-x pan-y;overflow:hidden;width:100%;max-width:100%}",
  "#root{overflow:hidden;width:100%;max-width:100vw}",
  "[role=button]:not([aria-disabled=true]):active,[role=tab]:active,[role=link]:active,[tabindex=\"0\"]:not(input):not(textarea):active{filter:brightness(.97);opacity:.94;transition:opacity .08s,filter .08s}",
  "svg{stroke-linecap:round;stroke-linejoin:round}",
  "input:focus,textarea:focus{outline:none}",
  "img{-webkit-user-drag:none;-webkit-touch-callout:none}",
  // holding a finger down should open our menus, not select text or pop the system callout
  "body,body *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}",
  "input,textarea,[contenteditable],[data-selectable],[data-selectable] *{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}",
  // the page's own pull-down replaces the browser's bounce
  "html,body{overscroll-behavior:none}",
  // the composer opens as a circle growing out of the + button
  "@keyframes rl-fabopen{0%{clip-path:circle(24px at calc(100% - 47px) calc(100% - 133px));opacity:.6}40%{opacity:1}100%{clip-path:circle(150% at calc(100% - 47px) calc(100% - 133px));opacity:1}}",
  // added to the home screen, iPhones leave a strip under the page unless it is stretched past the status bar
  "@media (display-mode:standalone){html{height:calc(100% + env(safe-area-inset-top))}}",
  "@media (pointer:coarse){*{scrollbar-width:none}*::-webkit-scrollbar{display:none}}",
].join("");

const BOOT = `(function(){try{var seg=(location.pathname.split("/")[1]||"");var pub=["e","o","v","join","schools","clubs","privacy","delete-account","terms","welcome","support","stripe","visit","features","for-orgs","safety","about","contact","sign-in","onboarding"];if(pub.indexOf(seg)>=0)return;var has=false;for(var i=0;i<localStorage.length;i++){if(/^sb-.*-auth-token$/.test(localStorage.key(i)||""))has=true}if(!has){if(seg==="")return;var p=location.pathname.split("/"),to={event:"e",org:"o",vote:"v"}[p[1]];location.replace(to&&p[2]&&p[2].length===36?"/"+to+"/"+p[2]:"/");return}var el=document.getElementById("rl-boot");el.style.display="flex";setTimeout(function(){el&&el.parentNode&&el.parentNode.removeChild(el)},7000)}catch(e){}})();`;
// After an update the code files have new names, so a copy of the app that was already open (a phone keeps the home
// screen app in memory) asks for files that are gone and stops on a blank page. When that happens, load the page
// again once; and if nothing has drawn after a while, do the same rather than leave a blank screen.
const RECOVER = `(function(){try{var KEY="rl-reloaded";var again=function(){try{var t=+sessionStorage.getItem(KEY)||0;if(Date.now()-t<30000)return;sessionStorage.setItem(KEY,String(Date.now()))}catch(e){}location.reload()};var bad=function(m){return /Loading chunk|ChunkLoadError|dynamically imported module|Importing a module script failed|Requiring unknown module|error loading dynamically/i.test(String(m||""))};window.addEventListener("error",function(e){var t=e&&e.target;if(bad(e&&e.message)||(t&&t.tagName==="SCRIPT"&&String(t.src||"").indexOf("/_expo/")>=0))again()},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;if(bad(r&&(r.message||r)))again()});setTimeout(function(){if(!window.__rlUp)again()},12000)}catch(e){}})();`;

// Root HTML for the website (static export).
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no, viewport-fit=cover" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Rally" />
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="author" content="Sidetask LLC" />
        <meta property="og:site_name" content="Rally" />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="en_US" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="theme-color" content="#faf6ee" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        {/* Reopening the app, the phone starts the page from scratch and for a moment shows the prebuilt page: empty
            cards and stand-in names. A signed-in person never needs to see that, so the logo covers the screen until
            the app has put back what they were last looking at (see restoreCache). Public pages are left alone. */}
        <div id="rl-boot" style={{ position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 99999, background: "#faf6ee", display: "none", alignItems: "center", justifyContent: "center" }}>
          <img src="/goose.png" alt="" width={86} height={83} />
        </div>
        <script dangerouslySetInnerHTML={{ __html: RECOVER }} />
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        {children}
      </body>
    </html>
  );
}
