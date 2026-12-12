// The website's look, shared by every public page: kraft-paper wall, taped flyers and prints, brand ink and pastels.
// One stylesheet string, dropped into each page once. Web only.
export const SITE_CSS = `
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_800ExtraBold.ttf) format("truetype"); font-weight: 800; font-display: swap; }
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_900Black.ttf) format("truetype"); font-weight: 900; font-display: swap; }
@font-face { font-family: "RallyDisplay"; src: url(/fonts/Outfit_600SemiBold.ttf) format("truetype"); font-weight: 600; font-display: swap; }
@font-face { font-family: "RallyHand"; src: url(/fonts/Caveat_700Bold.ttf) format("truetype"); font-weight: 700; font-display: swap; }
.rs { --ink:#4E3A2E; --ink2:#7a6d66; --paper:#faf6ee; --card:#fffdf6; --kraft:#E6D2BB; --kraft2:#dcc4a9; --pink:#ffd5d8; --pinkInk:#722C47;
  --blue:#E3E9EF; --blueInk:#566A7C; --butter:#F6E7CC; --rose:#C2737B; --honey:#E5B472;
  background: var(--paper); color: var(--ink); font-family: Figtree_500Medium, Figtree, system-ui, sans-serif; font-size: 17px; line-height: 1.55;
  -webkit-font-smoothing: antialiased; overflow-x: hidden; overflow-y: auto; height: 100vh; height: 100dvh; -webkit-overflow-scrolling: touch; }
.rs *, .rs *::before, .rs *::after { box-sizing: border-box; }
.rs a { color: inherit; }
.rs a:focus-visible, .rs button:focus-visible, .rs input:focus-visible { outline: 3px solid var(--rose); outline-offset: 3px; border-radius: 8px; }
.rs h1, .rs h2, .rs h3 { font-family: RallyDisplay, Outfit_700Bold, sans-serif; font-weight: 900; letter-spacing: -0.035em; line-height: 0.98; margin: 0; text-wrap: balance; }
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
.rs .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 48px; padding: 0 24px; border-radius: 14px; border: 0;
  background: var(--ink); color: var(--paper); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; text-decoration: none; cursor: pointer;
  box-shadow: 0 3px 0 rgba(40,24,12,0.35); transition: transform .12s ease, box-shadow .12s ease; }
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
.rs .tape { position: absolute; width: 92px; height: 26px; background: rgba(255,213,216,0.78); box-shadow: 0 1px 2px rgba(60,40,20,0.12);
  clip-path: polygon(3% 8%, 97% 0, 100% 92%, 0 100%); }
.rs .tape.blue { background: rgba(185,240,249,0.8); }
.rs .tape.butter { background: rgba(255,240,196,0.88); }
.rs .print { position: relative; background: #fffdf8; padding: 10px 10px 34px; box-shadow: 0 10px 22px rgba(60,38,18,0.22), 0 2px 4px rgba(60,38,18,0.14); }
.rs .print img { display: block; width: 100%; height: auto; }
.rs .print .cap { position: absolute; left: 12px; right: 12px; bottom: 7px; font-size: 21px; color: var(--ink); }

/* page header used by the inner pages */
.rs .pagehead { padding: 8px 0 64px; }
.rs .pagehead h1 { font-size: clamp(44px, 7vw, 84px); max-width: 15ch; }
.rs .pagehead p { margin-top: 18px; font-size: 19px; max-width: 46ch; color: #4E3A2E; }
.rs .prose { max-width: 680px; }
.rs .prose h2 { font-size: 30px; margin: 44px 0 12px; letter-spacing: -0.02em; }
.rs .prose p { margin: 0 0 14px; color: #4E3A2E; }

/* a group of things on the inner pages: a real screen beside a ruled list */
.rs .feat { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 56px; align-items: start; margin-bottom: 80px; }
.rs .feat .frame { border: 7px solid #2f2824; border-radius: 32px; overflow: hidden; background: #2f2824; box-shadow: 0 20px 40px rgba(50,30,14,0.18); position: sticky; top: 24px; }
.rs .feat .frame img { display: block; width: 100%; height: auto; border-radius: 25px; }
.rs .feat h2 { font-size: clamp(36px, 4vw, 52px); margin-bottom: 18px; }
.rs .feat ul { list-style: none; margin: 0; padding: 0; border-top: 2px solid var(--ink); }
.rs .feat li { display: grid; grid-template-columns: minmax(150px, 0.8fr) minmax(0, 1.4fr); gap: 8px 28px; padding: 18px 0; border-bottom: 1px dashed rgba(78,68,64,0.35); }
.rs .feat li b { font-family: RallyDisplay, sans-serif; font-weight: 800; font-size: 21px; letter-spacing: -0.02em; line-height: 1.15; }
.rs .feat li span { color: #4E3A2E; font-size: 17px; }
.rs .feat .hand { display: inline-block; margin-top: 18px; font-size: 26px; color: var(--pinkInk); transform: rotate(-2deg); }
@media (max-width: 860px) { .rs .feat { grid-template-columns: 1fr; gap: 26px; } .rs .feat .frame { position: static; width: min(240px, 70%); } .rs .feat li { grid-template-columns: 1fr; } }

/* schools on rally: the strip under the front page headline, and the full list page */
.rs .onrally { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 28px; }
.rs .onrally .lbl { font-size: 15px; color: #6b5d55; margin-right: 2px; }
.rs .chip { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px; border-radius: 11px; background: var(--card); text-decoration: none;
  font-family: RallyDisplay, sans-serif; font-weight: 800; font-size: 17px; letter-spacing: -0.01em; box-shadow: 0 2px 0 rgba(60,38,18,0.16); }
.rs .chip i { width: 8px; height: 8px; border-radius: 4px; background: #5fb37a; display: inline-block; }
.rs .chip.wait { background: transparent; box-shadow: none; border: 2px dashed rgba(78,68,64,0.4); color: #6b5d55; font-weight: 600; }
.rs .chip.more { background: var(--ink); color: var(--paper); }
.rs .slist { list-style: none; margin: 0; padding: 0; border-top: 3px solid var(--ink); }
.rs .slist li { display: grid; grid-template-columns: 120px minmax(0, 1fr) auto; gap: 6px 22px; align-items: baseline; padding: 22px 2px; border-bottom: 1px solid #e3d6c8; }
.rs .slist li b { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 38px; letter-spacing: -0.04em; line-height: 1; }
.rs .slist li .nm { font-size: 19px; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .slist li .meta { display: block; font-size: 15px; color: #6b5d55; font-family: Figtree_500Medium, Figtree, sans-serif; }
.rs .slist li .st { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 15px; color: #2f7a4b; white-space: nowrap; }
.rs .slist li.w b { color: #a8968a; font-size: 30px; }
.rs .slist li.w .st { color: var(--pinkInk); }
@media (max-width: 640px) { .rs .slist li { grid-template-columns: 1fr auto; } .rs .slist li b { grid-column: 1 / -1; } }

/* footer */
.rs .foot { padding: 64px 0 40px; border-top: 6px solid var(--ink); background: var(--paper); }
.rs .foot .cols { display: flex; flex-wrap: wrap; gap: 40px 64px; }
.rs .foot .cols > div { min-width: 150px; }
.rs .foot .lead { flex: 1 1 280px; max-width: 360px; }
.rs .foot h4 { margin: 0 0 10px; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; color: var(--ink2); }
.rs .foot a { display: block; text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 15px; margin: 6px 0; }
.rs .foot a:hover { text-decoration: underline; }
.rs .foot small { display: block; margin-top: 44px; color: var(--ink2); font-size: 13px; }
@media (prefers-reduced-motion: reduce) { .rs *, .rs *::before, .rs *::after { animation: none !important; transition: none !important; } }
`;
