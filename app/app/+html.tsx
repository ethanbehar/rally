import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

import { fx } from "@/lib/theme";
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
  // the public website (anything drawn inside .rs, while html has the "site" class; see src/lib/siteScroll.ts) is an ordinary web page: the document itself scrolls, so a phone
  // browser tucks its address bar and toolbar away as you read, and the strips behind those bars take the page's
  // colour instead of the app's cream. (the app keeps its one fixed screen.)
  // a page you've left stays in the document with display:none on it: leave that alone, or it shows above the new one
  "html.site,html.site body{overflow:visible!important;overflow-x:hidden!important;height:auto!important;touch-action:auto!important;overscroll-behavior:auto!important;background:var(--bar,#E6D2BB)!important}",
  "html.site #root,html.site #root div:has(.rs,[data-site]):not([style*=\"display: none\"]){position:static!important;display:block!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;transform:none!important;flex:none!important}",
  "html.site .rs{height:auto!important;min-height:100vh;min-height:100dvh;overflow:visible!important}",
  // only the thing actually under the finger dims: a card must not dim when a button inside it is pressed
  "[role=button]:not([aria-disabled=true]):active:not(:has([role=button]:active,[role=link]:active,[role=tab]:active,[tabindex=\"0\"]:active)),[role=tab]:active,[role=link]:active:not(:has([role=button]:active,[tabindex=\"0\"]:active)),[tabindex=\"0\"]:not(input):not(textarea):active:not(:has([role=button]:active,[role=link]:active,[tabindex=\"0\"]:active)){filter:brightness(.97);opacity:.94;transition:opacity .08s,filter .08s}",
  // a map is something you drag, not a button: it never dims under your finger
  ".leaflet-container:active,.mk-map-view:active,[data-map]:active{filter:none!important;opacity:1!important}",
  "svg{stroke-linecap:round;stroke-linejoin:round}",
  // dials, wheels and the map you place a pin on: dragging them must not also scroll the page underneath
  "[data-noscroll],[data-noscroll] *{touch-action:none}",
  "input:focus,textarea:focus{outline:none}",
  // a tapped button keeps focus; coming back to the app, the browser can draw a ring round it (the back arrow).
  // rings only for keyboard use, and never on touch screens
  "*:focus:not(:focus-visible){outline:none}",
  // messages under a mouse: the little buttons are always there and only fade in, so nothing is redrawn or moved
  "[data-msgbar]{opacity:0;pointer-events:none;transition:opacity 80ms}[data-msgrow]:hover [data-msgbar],[data-msgrow]:focus-within [data-msgbar]{opacity:1;pointer-events:auto}[data-msgrow=row]{border-radius:8px}[data-msgrow=row]:hover{background:rgba(120,95,75,.07)}",
  // home on a computer: whatever you point at on the board straightens up
  "[data-fold]:empty{display:none}",
  // the page builder on a computer: point at a block to outline it; the picked one stays outlined
  "[data-blk]{scroll-margin:40px;outline:2px solid transparent;outline-offset:0;transition:outline-color 90ms}[data-blk]:hover{outline-color:rgba(114,44,71,.35)}[data-blk=on]{outline-color:#722C47!important}[data-gap]{opacity:0;transition:opacity 120ms}[data-gap]:hover,[data-gap]:focus-visible{opacity:1}[data-blkbar]{opacity:0;pointer-events:none}[data-blk]:hover>[data-blkbar],[data-blk=on]>[data-blkbar],[data-blk]:focus-within>[data-blkbar]{opacity:1;pointer-events:auto}textarea{scrollbar-width:none}textarea::-webkit-scrollbar{display:none}textarea[data-grow]{field-sizing:content;resize:none;overflow:hidden}textarea[data-words]{display:block;border-radius:4px;resize:none;background:transparent;outline:1.5px dashed rgba(114,44,71,.35)!important;outline-offset:1px}textarea[data-words]:focus{outline:2px solid #722C47!important}",
  "@media (hover:none){*:focus,*:focus-visible{outline:none!important}}",
  "img{-webkit-user-drag:none;-webkit-touch-callout:none}",
  // holding a finger down should open our menus, not select text or pop the system callout
  "body,body *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}",
  "input,textarea,[contenteditable],[data-selectable],[data-selectable] *{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}",
  // the page's own pull-down replaces the browser's bounce
  "html,body{overscroll-behavior:none}",
  // the composer opens as a circle growing out of the + button
  '@property --ms{syntax:"<length>";inherits:false;initial-value:0px}@keyframes rl-waterwr{0%{--ms:0px}100%{--ms:2300px}}@keyframes rl-water{0%{filter:blur(2.5px);transform:scale(.985,.975)}45%{filter:blur(0.5px);transform:scale(1.003,1.006)}72%{transform:scale(.999,.998)}100%{filter:blur(0);transform:none}}@keyframes rl-fabshadow{0%{box-shadow:0 0 0 rgba(0,0,0,0)}100%{box-shadow:0 20px 50px rgba(40,20,10,0.28)}}@keyframes rl-fadein{0%{opacity:0}100%{opacity:1}}[data-fabin="1"]{-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 200 200\'%3E%3Cpolygon points=\'188.9,100.0 190.3,102.4 191.0,104.8 191.1,107.2 190.5,109.5 189.6,111.8 188.6,114.0 187.6,116.2 186.8,118.4 186.2,120.7 185.7,123.0 185.2,125.2 184.6,127.5 183.5,129.6 182.1,131.5 180.1,133.2 177.7,134.6 174.9,135.7 172.2,136.8 169.6,137.8 167.5,138.9 165.9,140.4 165.1,142.3 165.0,144.7 165.4,147.5 166.1,150.7 166.8,154.1 167.3,157.5 167.4,160.7 166.8,163.4 165.7,165.7 163.9,167.3 161.7,168.5 159.2,169.3 156.6,169.9 154.0,170.4 151.6,171.1 149.4,171.9 147.4,172.9 145.4,174.0 143.4,175.1 141.3,176.0 139.0,176.6 136.6,176.8 134.1,176.6 131.5,176.0 128.9,175.4 126.5,174.8 124.2,174.6 122.2,175.0 120.4,176.1 118.7,177.9 117.1,180.4 115.5,183.4 113.7,186.5 111.8,189.3 109.6,191.7 107.3,193.3 104.9,194.0 102.5,193.8 100.0,192.8 97.6,191.3 95.3,189.5 93.1,187.7 91.0,186.1 88.8,184.8 86.7,183.9 84.6,183.2 82.4,182.7 80.3,182.2 78.2,181.5 76.2,180.4 74.3,179.0 72.6,177.4 71.0,175.6 69.4,174.0 67.7,172.7 65.7,171.8 63.5,171.5 61.0,171.9 58.1,172.6 54.9,173.6 51.5,174.7 48.2,175.4 45.1,175.5 42.5,175.0 40.3,173.7 38.8,171.6 37.9,169.0 37.4,165.9 37.2,162.8 37.1,159.7 36.9,156.8 36.4,154.3 35.6,152.1 34.5,150.2 33.2,148.6 31.7,146.9 30.3,145.2 29.1,143.4 28.2,141.5 27.5,139.3 27.0,137.2 26.5,135.0 25.9,133.0 24.9,131.1 23.3,129.4 21.2,127.9 18.7,126.4 15.8,124.9 12.9,123.3 10.2,121.6 8.0,119.5 6.7,117.3 6.3,114.8 6.9,112.3 8.3,109.6 10.3,107.1 12.6,104.6 14.9,102.2 16.9,100.0 18.4,97.9 19.3,95.8 19.6,93.7 19.5,91.5 19.1,89.4 18.7,87.1 18.5,84.9 18.6,82.7 18.9,80.5 19.6,78.4 20.3,76.4 21.0,74.3 21.4,72.2 21.5,69.9 21.2,67.4 20.5,64.6 19.7,61.7 18.9,58.7 18.4,55.7 18.5,52.9 19.3,50.5 20.9,48.6 23.2,47.2 26.2,46.4 29.6,46.0 33.1,45.9 36.5,45.8 39.5,45.6 42.1,45.0 44.0,44.0 45.5,42.6 46.6,40.7 47.5,38.5 48.4,36.2 49.3,34.0 50.5,31.9 52.0,30.2 53.7,28.7 55.5,27.4 57.4,26.2 59.2,24.9 61.0,23.4 62.6,21.6 64.1,19.5 65.7,17.1 67.3,14.8 69.1,12.7 71.1,11.0 73.4,10.1 75.9,9.9 78.6,10.7 81.3,12.2 84.1,14.3 86.8,16.6 89.3,18.8 91.7,20.6 93.8,21.8 95.9,22.2 98.0,21.8 100.0,20.8 102.1,19.3 104.3,17.7 106.6,16.2 108.9,15.0 111.3,14.3 113.6,14.0 115.9,14.1 118.2,14.5 120.4,15.0 122.7,15.3 125.0,15.5 127.5,15.5 130.0,15.3 132.6,15.1 135.2,15.1 137.6,15.5 139.8,16.6 141.6,18.3 143.1,20.7 144.1,23.7 144.7,27.0 145.2,30.4 145.6,33.6 146.2,36.4 147.2,38.5 148.6,40.0 150.5,40.8 153.0,41.1 155.8,41.2 158.9,41.1 161.9,41.3 164.7,41.7 167.2,42.6 169.3,43.9 171.0,45.5 172.3,47.5 173.5,49.5 174.6,51.6 175.8,53.6 177.2,55.5 178.7,57.3 180.3,59.1 181.8,61.0 183.0,63.0 183.8,65.3 183.9,67.8 183.4,70.5 182.3,73.3 180.7,76.1 179.0,78.8 177.4,81.4 176.3,83.8 175.8,85.9 176.2,87.9 177.4,89.8 179.3,91.7 181.7,93.6 184.4,95.6 186.8,97.7\' fill=\'black\'/%3E%3C/svg%3E");mask-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 200 200\'%3E%3Cpolygon points=\'188.9,100.0 190.3,102.4 191.0,104.8 191.1,107.2 190.5,109.5 189.6,111.8 188.6,114.0 187.6,116.2 186.8,118.4 186.2,120.7 185.7,123.0 185.2,125.2 184.6,127.5 183.5,129.6 182.1,131.5 180.1,133.2 177.7,134.6 174.9,135.7 172.2,136.8 169.6,137.8 167.5,138.9 165.9,140.4 165.1,142.3 165.0,144.7 165.4,147.5 166.1,150.7 166.8,154.1 167.3,157.5 167.4,160.7 166.8,163.4 165.7,165.7 163.9,167.3 161.7,168.5 159.2,169.3 156.6,169.9 154.0,170.4 151.6,171.1 149.4,171.9 147.4,172.9 145.4,174.0 143.4,175.1 141.3,176.0 139.0,176.6 136.6,176.8 134.1,176.6 131.5,176.0 128.9,175.4 126.5,174.8 124.2,174.6 122.2,175.0 120.4,176.1 118.7,177.9 117.1,180.4 115.5,183.4 113.7,186.5 111.8,189.3 109.6,191.7 107.3,193.3 104.9,194.0 102.5,193.8 100.0,192.8 97.6,191.3 95.3,189.5 93.1,187.7 91.0,186.1 88.8,184.8 86.7,183.9 84.6,183.2 82.4,182.7 80.3,182.2 78.2,181.5 76.2,180.4 74.3,179.0 72.6,177.4 71.0,175.6 69.4,174.0 67.7,172.7 65.7,171.8 63.5,171.5 61.0,171.9 58.1,172.6 54.9,173.6 51.5,174.7 48.2,175.4 45.1,175.5 42.5,175.0 40.3,173.7 38.8,171.6 37.9,169.0 37.4,165.9 37.2,162.8 37.1,159.7 36.9,156.8 36.4,154.3 35.6,152.1 34.5,150.2 33.2,148.6 31.7,146.9 30.3,145.2 29.1,143.4 28.2,141.5 27.5,139.3 27.0,137.2 26.5,135.0 25.9,133.0 24.9,131.1 23.3,129.4 21.2,127.9 18.7,126.4 15.8,124.9 12.9,123.3 10.2,121.6 8.0,119.5 6.7,117.3 6.3,114.8 6.9,112.3 8.3,109.6 10.3,107.1 12.6,104.6 14.9,102.2 16.9,100.0 18.4,97.9 19.3,95.8 19.6,93.7 19.5,91.5 19.1,89.4 18.7,87.1 18.5,84.9 18.6,82.7 18.9,80.5 19.6,78.4 20.3,76.4 21.0,74.3 21.4,72.2 21.5,69.9 21.2,67.4 20.5,64.6 19.7,61.7 18.9,58.7 18.4,55.7 18.5,52.9 19.3,50.5 20.9,48.6 23.2,47.2 26.2,46.4 29.6,46.0 33.1,45.9 36.5,45.8 39.5,45.6 42.1,45.0 44.0,44.0 45.5,42.6 46.6,40.7 47.5,38.5 48.4,36.2 49.3,34.0 50.5,31.9 52.0,30.2 53.7,28.7 55.5,27.4 57.4,26.2 59.2,24.9 61.0,23.4 62.6,21.6 64.1,19.5 65.7,17.1 67.3,14.8 69.1,12.7 71.1,11.0 73.4,10.1 75.9,9.9 78.6,10.7 81.3,12.2 84.1,14.3 86.8,16.6 89.3,18.8 91.7,20.6 93.8,21.8 95.9,22.2 98.0,21.8 100.0,20.8 102.1,19.3 104.3,17.7 106.6,16.2 108.9,15.0 111.3,14.3 113.6,14.0 115.9,14.1 118.2,14.5 120.4,15.0 122.7,15.3 125.0,15.5 127.5,15.5 130.0,15.3 132.6,15.1 135.2,15.1 137.6,15.5 139.8,16.6 141.6,18.3 143.1,20.7 144.1,23.7 144.7,27.0 145.2,30.4 145.6,33.6 146.2,36.4 147.2,38.5 148.6,40.0 150.5,40.8 153.0,41.1 155.8,41.2 158.9,41.1 161.9,41.3 164.7,41.7 167.2,42.6 169.3,43.9 171.0,45.5 172.3,47.5 173.5,49.5 174.6,51.6 175.8,53.6 177.2,55.5 178.7,57.3 180.3,59.1 181.8,61.0 183.0,63.0 183.8,65.3 183.9,67.8 183.4,70.5 182.3,73.3 180.7,76.1 179.0,78.8 177.4,81.4 176.3,83.8 175.8,85.9 176.2,87.9 177.4,89.8 179.3,91.7 181.7,93.6 184.4,95.6 186.8,97.7\' fill=\'black\'/%3E%3C/svg%3E");-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-size:var(--ms) var(--ms);mask-size:var(--ms) var(--ms);-webkit-mask-position:right calc(37px - var(--ms) / 2) bottom calc(92px - var(--ms) / 2);mask-position:right calc(37px - var(--ms) / 2) bottom calc(92px - var(--ms) / 2);transform-origin:92% 96%;animation:rl-waterwr .62s cubic-bezier(0.22,0.55,0.3,1) both,rl-water .7s cubic-bezier(0.3,0.7,0.1,1) backwards,rl-fabshadow .6s ease backwards}[data-fabin="1"]>*{animation:rl-fadein .34s .14s ease backwards}',
  "@keyframes rl-fabopen{0%{clip-path:circle(24px at calc(100% - 47px) calc(100% - 133px));opacity:.6}40%{opacity:1}100%{clip-path:circle(150% at calc(100% - 47px) calc(100% - 133px));opacity:1}}",
  // added to the home screen, iPhones leave a strip under the page unless it is stretched past the status bar
  // (pinning the body instead broke the bottom bar, Dec 9: don't)
  "@media (display-mode:standalone){html{height:calc(100% + env(safe-area-inset-top))}}",
// the browser's own scroll bars are hidden on phones everywhere, and on the lists marked data-bars on every device:
  // those lists get rally's own hair-thin beige bar instead (lib/thinBars), which a phone's built-in bar can't be made into
  "@media (pointer:coarse){*{scrollbar-width:none}*::-webkit-scrollbar{display:none}}",
  "[data-bars]{scrollbar-width:none}[data-bars]::-webkit-scrollbar{display:none}",
  // a peeking popup's content does not rubber-band: at its top, a pull moves the popup instead
  "[data-nobounce]{overscroll-behavior:none}",
].join("");

// keeps the app itself on the phone (see public/sw.js). ?nosw=1 switches it off and clears it, for debugging.
const SW = `(function(){try{if(!("serviceWorker" in navigator))return;if(/[?&]nosw=1/.test(location.search)){navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister()})});if(window.caches)caches.keys().then(function(k){k.forEach(function(n){if(n.indexOf("rally-")===0)caches.delete(n)})});return}window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})})}catch(e){}})();`;
const WINTER = '<svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="xMidYMin meet" style="position:absolute;top:0;left:0;width:100%;height:24vh"><path d="M0 0H400V78C380 92 360 70 338 84C316 98 296 74 272 86C248 98 228 76 204 88C180 100 160 78 136 88C112 98 92 76 68 86C44 96 24 78 0 88Z" fill="#E3E9EF"/><g fill="#fffdf6"><circle cx="40" cy="22" r="2.4"/><circle cx="96" cy="48" r="1.8"/><circle cx="150" cy="18" r="2.2"/><circle cx="214" cy="44" r="2.6"/><circle cx="270" cy="20" r="1.8"/><circle cx="322" cy="52" r="2.2"/><circle cx="372" cy="26" r="2.4"/><circle cx="120" cy="66" r="1.6"/><circle cx="246" cy="70" r="1.6"/></g></svg>\n<svg aria-hidden="true" viewBox="0 0 400 170" preserveAspectRatio="xMidYMax meet" style="position:absolute;bottom:0;left:0;width:100%;height:30vh"><path d="M0 72C60 46 120 52 180 68S300 56 400 40V170H0Z" fill="#E3E9EF"/><g fill="#6699a4"><path d="M44 40L28 74H60Z"/><path d="M44 52L24 92H64Z"/><rect x="41" y="90" width="6" height="8"/><path d="M332 26L318 56H346Z"/><path d="M332 38L314 74H350Z"/><rect x="329" y="72" width="6" height="8"/><path d="M362 46L352 68H372Z"/><path d="M362 56L348 84H376Z"/><rect x="359" y="82" width="5" height="6"/></g><g><path d="M222 84H262V112H222Z" fill="#C2737B"/><path d="M216 86L242 66L268 86Z" fill="#722C47"/><path d="M214 88C222 80 234 72 242 66C250 72 262 80 270 88C262 86 252 84 242 84S222 86 214 88Z" fill="#fffdf6"/><rect x="236" y="96" width="11" height="16" fill="#F6E7CC"/><rect x="226" y="92" width="7" height="7" fill="#F6E7CC"/></g><path d="M0 108C70 92 150 98 220 112S330 104 400 92V170H0Z" fill="#fffdf6"/><path d="M0 108C70 92 150 98 220 112S330 104 400 92" fill="none" stroke="#E3D8CB" stroke-width="2"/><g fill="#6699a4"><path d="M120 86L108 110H132Z"/><path d="M120 96L104 126H136Z"/><rect x="117" y="124" width="6" height="7"/></g></svg><i class="fl" style="display:block;left:45%;width:4px;height:4px;background:#E3E9EF;opacity:.8;animation-duration:15s;animation-delay:-7s"></i><i class="fl" style="display:block;left:24%;width:4px;height:4px;background:#E7C9CC;opacity:.8;animation-duration:12s;animation-delay:-15s"></i><i class="fl" style="display:block;left:37%;width:5px;height:5px;background:#E3E9EF;opacity:.8;animation-duration:10s;animation-delay:-9s"></i><i class="fl" style="display:block;left:2%;width:4px;height:4px;background:#B9CDD3;opacity:.8;animation-duration:13s;animation-delay:-9s"></i><i class="fl" style="display:block;left:67%;width:4px;height:4px;background:#B9CDD3;opacity:.8;animation-duration:12s;animation-delay:-13s"></i><i class="fl" style="display:block;left:56%;width:5px;height:5px;background:#E7C9CC;opacity:.8;animation-duration:13s;animation-delay:-13s"></i><i class="fl" style="display:block;left:59%;width:5px;height:5px;background:#B9CDD3;opacity:.8;animation-duration:11s;animation-delay:-7s"></i><i class="fl" style="display:block;left:41%;width:4px;height:4px;background:#E7C9CC;opacity:.8;animation-duration:13s;animation-delay:-1s"></i><i class="fl" style="display:block;left:12%;width:6px;height:6px;background:#E3E9EF;opacity:.8;animation-duration:9s;animation-delay:-14s"></i><i class="fl" style="display:block;left:82%;width:5px;height:5px;background:#B9CDD3;opacity:.8;animation-duration:13s;animation-delay:-15s"></i><i class="fl" style="display:block;left:91%;width:4px;height:4px;background:#E3E9EF;opacity:.8;animation-duration:14s;animation-delay:-4s"></i><i class="fl" style="display:block;left:88%;width:4px;height:4px;background:#B9CDD3;opacity:.8;animation-duration:12s;animation-delay:-2s"></i><i class="fl" style="display:block;left:54%;width:6px;height:6px;background:#E3E9EF;opacity:.8;animation-duration:12s;animation-delay:-14s"></i><i class="fl" style="display:block;left:37%;width:5px;height:5px;background:#B9CDD3;opacity:.8;animation-duration:11s;animation-delay:-11s"></i><i class="fl" style="display:block;left:57%;width:4px;height:4px;background:#E3E9EF;opacity:.8;animation-duration:14s;animation-delay:-6s"></i><i class="fl" style="display:block;left:43%;width:5px;height:5px;background:#E7C9CC;opacity:.8;animation-duration:10s;animation-delay:-1s"></i><i class="fl" style="display:block;left:92%;width:6px;height:6px;background:#E3E9EF;opacity:.8;animation-duration:12s;animation-delay:-8s"></i><i class="fl" style="display:block;left:76%;width:4px;height:4px;background:#E7C9CC;opacity:.8;animation-duration:12s;animation-delay:-3s"></i>';
// on a computer that scene is one phone's width, so it sat in the middle with nothing either side. there it's laid four
// across, every other one flipped so the hills meet, with the cabin once
const WINTER_WIDE = (() => {
  const [sky, hills] = WINTER.split("\n"), body = (x: string) => x.slice(x.indexOf(">") + 1, x.lastIndexOf("</svg>"));
  const across = (x: string, last?: string) => `<g>${x}</g><g transform="translate(800) scale(-1 1)">${x}</g><g transform="translate(800)">${last ?? x}</g><g transform="translate(1600) scale(-1 1)">${x}</g>`;
  const all = body(hills), a = all.indexOf('<g><path d="M222'), b = all.indexOf("</g>", a) + 4, bare = a < 0 ? all : all.slice(0, a) + all.slice(b);
  const svg = (kids: string, h: number, at: string, vh: number) => `<svg aria-hidden="true" viewBox="0 0 1600 ${h}" preserveAspectRatio="xMidY${at} slice" style="position:absolute;${at === "Min" ? "top" : "bottom"}:0;left:0;width:100%;height:${vh}vh">${kids}</svg>`;
  return svg(across(body(sky)), 120, "Min", 24) + svg(across(bare, all), 170, "Max", 30);
})();
const BOOT_CSS = `@media (min-width:700px){.wn{display:none}}@media (max-width:699px){.ww{display:none}}
@keyframes rlSnow{from{transform:translateY(-10vh)}to{transform:translateY(110vh)}}
.fl{position:absolute;top:0;border-radius:50%;animation:rlSnow linear infinite}
@font-face{font-family:rlBoot;src:url(/fonts/Outfit_700Bold.ttf) format("truetype");font-weight:700;font-display:block}
.rlb-name{opacity:0;animation:rlbIn .35s ease-out .08s both}
.rlb-roll{animation:rlbRoll .75s cubic-bezier(.3,.05,.15,1) .25s both;will-change:transform}
.rlb-tag{opacity:0;animation:rlbTag .3s ease-out 1s both}#rl-boot.rlb-still .rlb-name,#rl-boot.rlb-still .rlb-tag{animation:none;opacity:1}#rl-boot.rlb-still .rlb-roll{animation:none;transform:translateY(-120px)}
@keyframes rlbIn{from{opacity:0}to{opacity:1}}
@keyframes rlbRoll{from{transform:translateY(0)}to{transform:translateY(-120px)}}
@keyframes rlbTag{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}`;
const BOOT = `(function(){try{var seg=(location.pathname.split("/")[1]||"");var pub=["e","o","v","i","join","schools","clubs","privacy","delete-account","terms","welcome","support","stripe","visit","features","for-orgs","for-businesses","safety","about","contact","sign-in","onboarding"];if(pub.indexOf(seg)>=0)return;var has=false;for(var i=0;i<localStorage.length;i++){if(/^sb-.*-auth-token$/.test(localStorage.key(i)||""))has=true}if(!has){if(seg==="")return;if(/^\\/[a-z0-9-]+\\/[a-z0-9_.-]+(\\/e\\/[a-z0-9_-]+)?\\/?$/i.test(location.pathname)&&!{event:1,org:1,vote:1}[seg])return;var p=location.pathname.split("/"),to={event:"e",org:"o",vote:"v"}[p[1]];location.replace(to&&p[2]&&p[2].length===36?"/"+to+"/"+p[2]:"/");return}var el=document.getElementById("rl-boot");try{var u=+sessionStorage.getItem("rl-upd")||0;if(Date.now()-u<15000){el.className="rlb-still";sessionStorage.removeItem("rl-upd")}}catch(e){}el.style.display="flex";window.__rlBoot=Date.now();var gone=function(){el&&el.parentNode&&el.parentNode.removeChild(el)};var wait=setInterval(function(){var t=Date.now()-window.__rlBoot;if((window.__rlUp&&t>7000)||t>30000){clearInterval(wait);gone()}},500)}catch(e){}})();`;
// After an update the code files have new names, so a copy of the app that was already open (a phone keeps the home
// screen app in memory) asks for files that are gone and stops on a blank page. When that happens, load the page
// again once; and if nothing has drawn after a while, do the same rather than leave a blank screen.
// a swipe that starts right at the screen's edge is also iOS's own back/forward gesture, which in the home-screen
// app moves through browser history on top of rally's own swipe (two pages at once). claiming touches that start in
// the outer 32pt stops that. a claimed touch never becomes a click, and rally's buttons act on the click, so a
// button near the edge went dead (the invite button in an org, "pay", the dots on a card). a touch there that
// lifts without moving is turned back into a click on whatever is under it. (an icon's own drawing can't be clicked,
// so it goes to the button around it: the + on a page's top right did nothing when you hit the plus itself, Dec 31)
const EDGE = `(function(){try{var tap=null;document.addEventListener("touchstart",function(e){if(document.documentElement.classList.contains("site"))return;var t=e.touches&&e.touches[0];if(!t||e.touches.length>1)return;var g=e.target;if(g&&(g.tagName==="INPUT"||g.tagName==="TEXTAREA"||g.isContentEditable))return;if(t.clientX<32||t.clientX>window.innerWidth-32){e.preventDefault();tap={x:t.clientX,y:t.clientY,at:Date.now(),ok:true}}else tap=null},{passive:false});document.addEventListener("touchmove",function(e){var t=e.touches&&e.touches[0];if(tap&&t&&(Math.abs(t.clientX-tap.x)>10||Math.abs(t.clientY-tap.y)>10))tap.ok=false},{passive:true});document.addEventListener("touchend",function(){var p=tap;tap=null;if(!p||!p.ok||Date.now()-p.at>450)return;var el=document.elementFromPoint(p.x,p.y);while(el&&!el.click)el=el.parentElement;if(el)el.click()},{passive:true});document.addEventListener("touchcancel",function(){tap=null},{passive:true})}catch(e){}})();`;
// The last net. If rally has started but there's been nothing at all on the screen for a few seconds, say so and offer a way
// out. Plain script, so it works even when the app itself is what stopped.
const WATCH = `(function(){var n=0,box=null;var empty=function(){var r=document.getElementById("root");if(!r)return false;if(document.getElementById("rl-boot"))return false;var w=innerWidth,h=innerHeight,p=[[.5,.5],[.5,.25],[.5,.75],[.7,.4]];if((document.body.innerText||"").trim().length>160)return false;var side=w>=900?100:0;var t=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),x;while(x=t.nextNode()){if(!x.nodeValue.trim()||!x.parentElement)continue;var b=x.parentElement.getBoundingClientRect();if(b.width&&b.right>side+20&&b.top<h&&b.bottom>0&&b.left<w)return false}var m=document.querySelectorAll("img,video,canvas,iframe,[aria-label=Loading],[data-loading],input,textarea");for(var i=0;i<m.length;i++){var c=m[i].getBoundingClientRect();if(c.width>20&&c.right>side+20&&c.top<h&&c.bottom>0)return false}return true};var out=function(){if(box)return;box=document.createElement("div");box.setAttribute("style","position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#FBF6EC;color:#4E3A2E;font:600 16px system-ui;text-align:center;padding:24px");var t=document.createElement("div");t.textContent="this page didn't load";t.style.cssText="font-size:22px;font-weight:800";var b=function(l,f,d){var e=document.createElement("button");e.textContent=l;e.style.cssText="height:46px;padding:0 20px;border:0;border-radius:12px;font:700 15px system-ui;cursor:pointer;"+(d?"background:#4E3A2E;color:#FBF6EC":"background:#EDE5D8;color:#4E3A2E");e.onclick=f;return e};var r=document.createElement("div");r.style.cssText="display:flex;gap:8px;margin-top:6px";r.appendChild(b("try again",function(){location.reload()},1));r.appendChild(b("go back",function(){box.remove();box=null;n=0;history.back()}));r.appendChild(b("home",function(){location.assign("/")}));box.appendChild(t);box.appendChild(r);document.body.appendChild(box)};setInterval(function(){if(document.hidden||!window.__rlUp){n=0;return}if(empty()){if(++n>=4)out()}else{n=0;if(box){box.remove();box=null}}},1500)})()`;
const RECOVER = `(function(){try{var KEY="rl-reloaded";var again=function(){try{var t=+sessionStorage.getItem(KEY)||0;if(Date.now()-t<30000)return;sessionStorage.setItem(KEY,String(Date.now()))}catch(e){}var go=function(){location.reload()};try{if(window.caches&&caches.keys){caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf("rally-shell")===0}).map(function(n){return caches.delete(n)}))}).then(go,go);return}}catch(e){}go()};var bad=function(m){return /Loading chunk|ChunkLoadError|dynamically imported module|Importing a module script failed|Requiring unknown module|error loading dynamically/i.test(String(m||""))};window.addEventListener("error",function(e){var t=e&&e.target;if(bad(e&&e.message)||(t&&t.tagName==="SCRIPT"&&String(t.src||"").indexOf("/_expo/")>=0))again()},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;if(bad(r&&(r.message||r)))again()});setTimeout(function(){if(!window.__rlUp)again()},12000)}catch(e){}})();`;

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
        <meta name="apple-mobile-web-app-title" content="rally" />
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="author" content="Sidetask LLC" />
        <meta property="og:site_name" content="rally" />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="en_US" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="theme-color" content={fx.paper} />
        <ScrollViewStyleReset />
        <link rel="preload" href="/fonts/Outfit_700Bold.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <style dangerouslySetInnerHTML={{ __html: BOOT_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: SW }} />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        {/* The duck sits exactly where the opening (Splash) draws it, so the hand-off from this page to the app is seamless.
            Reopening the app, the phone starts the page from scratch and for a moment shows the prebuilt page: empty
            cards and stand-in names. A signed-in person never needs to see that, so the logo covers the screen until
            the app has put back what they were last looking at (see restoreCache). Public pages are left alone. */}
        {/* the whole opening is drawn by the page itself, in CSS, so it starts the instant the page arrives and runs
            smoothly while the app loads underneath (it used to wait for the app, then stutter as the app started) */}
        <div id="rl-boot" style={{ position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 99999, background: fx.paper, display: "none", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, paddingBottom: 40, boxSizing: "border-box", transition: "opacity .3s ease-out" }}>
          {/* a winter scene: sky and falling snow up top, snowy hills with pines and a little rose cabin at the bottom; the middle stays cream */}
          <div aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden", pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: `<div class="wn">${WINTER}</div><div class="ww">${WINTER_WIDE}</div>` }} />
          <img src="/goose.png" alt="" width={120} height={116} style={{ position: "relative" }} />
          <div className="rlb-name" style={{ position: "relative", fontFamily: "rlBoot, system-ui, sans-serif", fontWeight: 700, fontSize: 46, lineHeight: "48px", letterSpacing: -1, color: fx.ink }}>rally</div>
          <div className="rlb-name" style={{ position: "relative", width: 300, height: 40, overflow: "hidden" }}>
            <div className="rlb-roll">
              {["events", "clubs", "side tasks", "campus"].map((w, i) => <div key={w} style={{ height: 40, lineHeight: "40px", textAlign: "center", fontFamily: "rlBoot, system-ui, sans-serif", fontWeight: 700, fontSize: 28, color: i % 2 ? fx.rose : "#6699a4" }}>{w}</div>)}
            </div>
          </div>
          <div className="rlb-tag" style={{ position: "relative", marginTop: -6, fontFamily: "system-ui, sans-serif", fontSize: 15, lineHeight: "20px", color: "#8A6450" }}>all in one place</div>
        </div>
        <script dangerouslySetInnerHTML={{ __html: RECOVER }} />
        <script dangerouslySetInnerHTML={{ __html: WATCH }} />
        <script dangerouslySetInnerHTML={{ __html: EDGE }} />
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        {children}
        {/* a website page arriving straight from the server is in website mode from its first frame, before the app has started
            (not when the opening duck is up: that means a signed-in person, who is about to get the app instead) */}
        <script dangerouslySetInnerHTML={{ __html: `if(!window.__rlBoot&&document.querySelector(".rs,[data-site]"))document.documentElement.classList.add("site")` }} />
      </body>
    </html>
  );
}
