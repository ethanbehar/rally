// The website's look, shared by every public page: a coloured paper wall with things pinned to it, a ripped edge, then
// plain cream paper with big type. The moving parts are in motion.web.tsx.
// One stylesheet string, dropped into each page once. Web only.
export const SITE_CSS = `
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_800ExtraBold.ttf) format("truetype"); font-weight: 800; font-display: swap; }
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_900Black.ttf) format("truetype"); font-weight: 900; font-display: swap; }
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_600SemiBold.ttf) format("truetype"); font-weight: 600; font-display: swap; }
@font-face { font-family: "RallyHand"; src: url(/fonts/Caveat_700Bold.ttf) format("truetype"); font-weight: 700; font-display: swap; }
.rs { --ink:#4E3A2E; --ink2:#7a6d66; --paper:#faf6ee; --card:#fffdf6; --kraft:#E6D2BB; --kraft2:#dcc4a9; --pink:#F3E3EA; --pinkInk:#722C47;
  --blue:#E3E9EF; --blueInk:#566A7C; --butter:#F6E7CC; --rose:#C2737B; --honey:#E5B472;
  background: var(--paper); color: var(--ink); font-family: Figtree_500Medium, Figtree, system-ui, sans-serif; font-size: 17px; line-height: 1.55;
  -webkit-font-smoothing: antialiased; overflow-x: hidden; overflow-y: auto; height: 100vh; height: 100dvh; -webkit-overflow-scrolling: touch; }
.rs *, .rs *::before, .rs *::after { box-sizing: border-box; }
.rs a { color: inherit; }
.rs a:focus-visible, .rs button:focus-visible, .rs input:focus-visible { outline: 3px solid var(--rose); outline-offset: 3px; border-radius: 8px; }
.rs h1, .rs h2, .rs h3 { font-family: RallyDisplay, Outfit_700Bold, sans-serif; font-weight: 900; letter-spacing: -0.038em; word-spacing: 0.05em; line-height: 0.94; margin: 0; text-wrap: balance; }
.rs p { margin: 0; }
.rs .wrap { width: 100%; max-width: 1180px; margin: 0 auto; padding: 0 24px; }
.rs .hand { font-family: RallyHand, Caveat_700Bold, cursive; font-weight: 700; letter-spacing: 0; line-height: 1; }

/* the wall: kraft paper with a faint fibre texture */
.rs .wall { background-color: var(--kraft);
  background-image: radial-gradient(rgba(120,84,50,0.07) 1px, transparent 1.4px), radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1.6px);
  background-size: 7px 7px, 11px 11px; background-position: 0 0, 3px 5px; }

/* nav */
.rs .nav { display: flex; align-items: center; gap: 26px; padding: 22px 0; }
.rs .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; margin-right: auto; }
.rs .brand img { height: 40px; width: auto; }
.rs .brand span { font-family: RallyDisplay, Outfit_700Bold, sans-serif; font-weight: 900; font-size: 30px; letter-spacing: -0.04em; }
.rs .nav a.l { text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 15px; }
.rs .nav a.l:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
.rs .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 48px; padding: 0 24px; border-radius: 12px; border: 0;
  background: var(--ink); color: var(--paper); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; text-decoration: none; cursor: pointer;
  box-shadow: 0 3px 0 rgba(40,24,12,0.35); white-space: nowrap; transition: transform .12s ease, box-shadow .12s ease; }
.rs .btn:active { transform: translateY(2px); box-shadow: 0 1px 0 rgba(40,24,12,0.35); }
.rs .btn.small { height: 40px; padding: 0 16px; font-size: 14.5px; border-radius: 12px; }
.rs .btn.paper { background: var(--card); color: var(--ink); box-shadow: 0 3px 0 rgba(40,24,12,0.18); }
.rs .nav { position: relative; }
.rs .nav .menu { display: none; width: 40px; height: 40px; border-radius: 12px; border: 2px solid var(--ink); background: transparent; color: var(--ink); align-items: center; justify-content: center; cursor: pointer; }
.rs .nav .drop { position: absolute; z-index: 20; top: 72px; right: 0; left: 0; display: flex; flex-direction: column; padding: 8px; background: var(--card); border-radius: 18px; box-shadow: 0 18px 40px rgba(60,38,18,0.25); }
.rs .nav .drop a { padding: 14px 14px; text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 18px; border-radius: 12px; }
.rs .nav .drop a:hover { background: var(--paper); }
@media (max-width: 860px) { .rs .nav a.l { display: none; } .rs .nav { gap: 10px; } .rs .nav .menu { display: inline-flex; } }
@media (min-width: 861px) { .rs .nav .drop { display: none; } }

/* taped paper */
.rs .tape { position: absolute; width: 92px; height: 26px; background: rgba(246,231,204,0.9); box-shadow: 0 1px 2px rgba(60,40,20,0.12);
  clip-path: polygon(3% 8%, 97% 0, 100% 92%, 0 100%); }
.rs .tape.blue { background: rgba(227,233,239,0.9); }
.rs .tape.butter { background: rgba(229,180,114,0.7); }
.rs .print { position: relative; background: #fffdf8; padding: 10px 10px 34px; box-shadow: 0 10px 22px rgba(60,38,18,0.22), 0 2px 4px rgba(60,38,18,0.14); }
.rs .print img { display: block; width: 100%; height: auto; }
.rs .print .cap { position: absolute; left: 12px; right: 12px; bottom: 7px; font-size: 21px; color: var(--ink); }

/* a page's wall: one colour of paper, the headline, a few things pinned up */
.rs .top { position: relative; background: var(--wall); color: var(--on); --wall: #E6D2BB; --on: #4E3A2E; }
.rs .top.ox { --wall: #722C47; --on: #faf6ee; } .rs .top.denim { --wall: #566A7C; --on: #fffdf6; } .rs .top.wheat { --wall: #D89D3F; --on: #3A2A1C; } .rs .top.ink { --wall: #4E3A2E; --on: #faf6ee; }
.rs .top .grain { position: absolute; inset: 0; background: url(/site/home/grain.png); opacity: .7; pointer-events: none; }
.rs .top > .wrap { position: relative; z-index: 3; }
.rs .top .nav { padding: 16px 0; }
.rs .top .nav > .btn.small { background: transparent; box-shadow: none; color: inherit; padding: 0 6px; }
.rs .top .nav .menu { border-color: transparent; color: inherit; }
.rs .top .nav .drop { color: var(--ink); }
.rs .pagehead { padding: 34px 0 96px; }
.rs .pagehead h1 { font-size: clamp(54px, 15.6vw, 148px); letter-spacing: -.05em; line-height: .88; max-width: 8.6ch; overflow-wrap: break-word; }
.rs .pagehead p { margin-top: 26px; font-size: 20px; line-height: 1.4; max-width: 27ch; }
.rs .pagehead.tall { padding-bottom: 330px; }
.rs .pagehead.small h1 { font-size: clamp(44px, 11.5vw, 96px); max-width: 13ch; }
.rs .pagehead.small { padding-bottom: 76px; }
.rs .pagehead.small p { max-width: 40ch; }
.rs .rise { display: inline-block; overflow: hidden; vertical-align: top; padding: .06em .07em .2em 0; margin: -.06em -.07em -.2em 0; }
.rs .rise > span { display: inline-block; transform-origin: 0 100%; animation: p-up .9s cubic-bezier(.16,1,.3,1) both; animation-delay: calc(var(--d) - var(--e, 0s)); }
@keyframes p-up { from { transform: translateY(112%) rotate(5deg); } to { transform: none; } }

.rs .pins { position: absolute; z-index: 2; inset: 0; pointer-events: none; overflow: clip; overflow-clip-margin: 40px; }
.rs .pin0 { position: absolute; will-change: transform; }
.rs .pin0 > span { display: block; animation: p-drop .8s cubic-bezier(.2,1.25,.35,1) both; animation-delay: calc(var(--d) - var(--e, 0s)); }
@keyframes p-drop { from { opacity: 0; transform: translateY(-46px) rotate(9deg) scale(1.12); } 45% { opacity: 1; } to { opacity: 1; transform: none; } }
@media (min-width: 860px) { .rs .pins { left: 58%; } .rs .pagehead.tall { padding-bottom: 150px; min-height: 560px; } .rs .pagehead p { font-size: 22px; } }
.p-print { display: block; position: relative; background: #fffdf6; padding: 4.5%; box-shadow: 0 10px 24px rgba(35,18,8,.3), 0 1px 2px rgba(35,18,8,.25); }
.p-print.cap { padding-bottom: 19%; }
.p-print img, .p-fly img { display: block; width: 100%; height: auto; }
.p-print em { position: absolute; left: 6%; right: 6%; bottom: 4%; font-style: normal; font-size: 21px; color: var(--ink); white-space: nowrap; }
.p-fly { display: block; position: relative; box-shadow: 0 10px 22px rgba(35,18,8,.28); }
.p-tape { position: absolute; z-index: 2; top: -9px; left: 50%; width: 62px; height: 20px; margin-left: -31px; background: rgba(246,231,204,.88); rotate: -4deg; clip-path: polygon(0 12%, 4% 0, 97% 6%, 100% 34%, 97% 60%, 100% 100%, 3% 94%, 0 62%, 3% 40%); }
.p-tape.b { background: rgba(227,233,239,.9); rotate: 6deg; }
.p-tick { display: grid; grid-template-columns: auto auto; gap: 1px 14px; padding: 10px 14px 10px 17px; background: #D89D3F; color: #3A2A1C; font-size: 13px; line-height: 1.25; white-space: nowrap; -webkit-mask: radial-gradient(circle 6px at 0 50%, #0000 97%, #000); mask: radial-gradient(circle 6px at 0 50%, #0000 97%, #000); }
.p-tick b { grid-column: 1; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 20px; letter-spacing: -.03em; line-height: 1; }
.p-tick > span { grid-column: 1; } .p-tick u { grid-column: 2; grid-row: 1 / 3; text-decoration: none; writing-mode: vertical-rl; border-left: 2px dashed rgba(58,42,28,.5); padding-left: 7px; letter-spacing: .08em; text-align: center; }
.p-tag { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 12px; background: #fffdf6; color: var(--ink); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14.5px; border-radius: 4px; white-space: nowrap; box-shadow: 0 5px 12px rgba(35,18,8,.25); }
.p-tag i { width: 8px; height: 8px; border-radius: 4px; background: #722C47; } .p-tag.now { background: #D89D3F; color: #3A2A1C; }

/* the paper under it */
.rs .sheet0 { position: relative; background: var(--paper); }
.rs .torn { position: absolute; z-index: 4; left: 0; bottom: calc(100% - 2px); width: 100%; height: 44px; display: block; pointer-events: none; }
@media (min-width: 800px) { .rs .torn { height: 60px; } }
.rs .page { padding-top: 60px; padding-bottom: 100px; }
.rs .page > p { font-size: 17.5px; max-width: 62ch; } .rs .page > p + p { margin-top: 12px; }
.rs .page > .bl:first-child { border-top: 0; padding-top: 6px; }
.rs.awake .rv { opacity: 0; transform: translateY(40px) rotate(var(--t, 0deg)); }
.rs .rv { transition: opacity .5s ease-out, transform .95s cubic-bezier(.2,1.3,.35,1); transition-delay: var(--d, 0s); }
.rs.awake .rv.seen { opacity: 1; transform: none; }
.rs .big { font-size: clamp(42px, 11.4vw, 92px); }
.rs .t { font-family: Figtree_700Bold, Figtree, sans-serif; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
.rs .field { height: 54px; width: 100%; min-width: 0; border: 2px solid var(--ink); border-radius: 12px; padding: 0 15px; font: inherit; font-size: 17px; background: var(--card); color: var(--ink); }
.rs textarea.field { height: auto; padding: 13px 15px; resize: vertical; }
.rs .go2 { display: flex; flex-wrap: wrap; gap: 16px 22px; align-items: center; margin-top: 34px; }

/* pages you read: a heading, then the words. side by side when there's room */
.rs .bl { padding: 30px 0 32px; border-top: 2px solid var(--ink); }
.rs .bl h2 { font-size: 31px; line-height: 1; margin-bottom: 14px; }
.rs .bl p, .rs .bl li { font-size: 17.5px; line-height: 1.55; max-width: 62ch; }
.rs .bl p + p, .rs .bl ul + p, .rs .bl p + ul { margin-top: 12px; }
.rs .bl ul { margin: 0; padding-left: 20px; display: grid; gap: 8px; }
.rs .bl a { text-underline-offset: 4px; }
@media (min-width: 860px) { .rs .bl { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); gap: 40px; padding: 38px 0 42px; } .rs .bl h2 { font-size: 38px; max-width: 11ch; margin: 0; } }

/* rows that go somewhere */
.rs .rows0 { list-style: none; margin: 0; padding: 0; border-top: 2px solid var(--ink); }
.rs .rows0 a { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 18px; align-items: center; padding: 22px 0; border-bottom: 1px solid #dccdb9; text-decoration: none; transition: padding-left .25s cubic-bezier(.2,1.3,.35,1); }
.rs .rows0 a:active { padding-left: 10px; }
@media (hover: hover) { .rs .rows0 a:hover { padding-left: 14px; } }
.rs .rows0 b { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: clamp(27px, 7.4vw, 42px); letter-spacing: -.035em; line-height: 1; }
.rs .rows0 span { grid-column: 1; font-size: 16.5px; color: #6b5d55; }
.rs .rows0 svg { grid-column: 2; grid-row: 1 / 3; width: 22px; height: 22px; }

/* schools on rally: the strip under the front page headline, and the full list page */
.rs .onrally { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 28px; }
.rs .onrally .lbl { font-size: 15px; color: #6b5d55; margin-right: 2px; }
.rs .chip { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px; border-radius: 11px; background: var(--card); text-decoration: none;
  font-family: RallyDisplay, sans-serif; font-weight: 800; font-size: 17px; letter-spacing: -0.01em; box-shadow: 0 2px 0 rgba(60,38,18,0.16); }
.rs .chip i { width: 8px; height: 8px; border-radius: 4px; background: var(--blueInk); display: inline-block; }
.rs .chip.wait { background: transparent; box-shadow: none; border: 2px dashed rgba(78,68,64,0.4); color: #6b5d55; font-weight: 600; }
.rs .chip.more { background: var(--ink); color: var(--paper); }
.rs .slist { list-style: none; margin: 0; padding: 0; border-top: 3px solid var(--ink); }
.rs .slist li { display: grid; grid-template-columns: 120px minmax(0, 1fr) auto; gap: 6px 22px; align-items: baseline; padding: 22px 2px; border-bottom: 1px solid #e3d6c8; }
.rs .slist li b { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 38px; letter-spacing: -0.04em; line-height: 1; }
.rs .slist li .nm { font-size: 19px; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .slist li .meta { display: block; font-size: 15px; color: #6b5d55; font-family: Figtree_500Medium, Figtree, sans-serif; }
.rs .slist li .st { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 15px; color: var(--blueInk); white-space: nowrap; }
.rs .slist li.w b { color: #a8968a; font-size: 30px; }
.rs .slist li.w .st { color: var(--pinkInk); }
@media (max-width: 640px) { .rs .slist li { grid-template-columns: 1fr auto; } .rs .slist li b { grid-column: 1 / -1; } }

/* the end */
.rs .end { background: var(--paper); font-size: 15px; padding-bottom: 34px; }
.rs .end nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 20px; padding: 18px 0 16px; border-top: 2px solid var(--ink); }
.rs .end nav a { text-decoration: none; padding: 9px 0; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .end nav a:hover { text-decoration: underline; text-underline-offset: 4px; }
.rs .end small { display: block; color: #6b5d55; font-size: 13px; line-height: 1.5; }
@media (min-width: 700px) { .rs .end nav { display: flex; flex-wrap: wrap; gap: 0 26px; } }
@media (max-width: 860px) { .rs .wrap { padding-left: 20px; padding-right: 20px; } }
@media (prefers-reduced-motion: reduce) { .rs *, .rs *::before, .rs *::after { animation: none !important; transition: none !important; } .rs.awake .rv { opacity: 1; transform: none; } }
`;
