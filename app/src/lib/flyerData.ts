// The flyer looks, backgrounds and themed sets, as in the prototype. Drawn by /fly.js on a canvas (web only).
/* eslint-disable */
export type FlyBg = { k: string; name: string; grad?: string[]; mesh?: [string, [number, number, string][]]; fill?: string; photo?: string; ink: string; accent?: string; [x: string]: any };
export type FlyPreset = { id: string; name: string; tpl: string; bg: string; fx: Record<string, boolean>; font: string; theme?: string };
export const GR: FlyBg[] = [
{ k: 'g:cotton', name: 'cotton candy', mesh: ['#ffd5d8', [[0.15, 0.15, '#b9f0f9'], [0.85, 0.75, '#FFF0C4'], [0.9, 0.1, '#f7b8c4']]], ink: '#4E4440' },
{ k: 'g:sunset', name: 'sunset', grad: ['#ffb199', '#ffd5d8', '#FFF0C4'], ink: '#4E4440' },
{ k: 'g:lagoon', name: 'lagoon', mesh: ['#b9f0f9', [[0.1, 0.8, '#DCE5D2'], [0.85, 0.2, '#e3d9ff'], [0.6, 0.95, '#ffd5d8']]], ink: '#2f4f57', accent: '#46717B' },
{ k: 'g:peach', name: 'peach', grad: ['#ffe0c2', '#ffb3a7', '#f48fa0'], ink: '#4E2f2f', accent: '#d9566f' },
{ k: 'g:matcha', name: 'matcha', grad: ['#e9f3d9', '#c9e0b4', '#FFF0C4'], ink: '#33492c', accent: '#4F6B45' },
{ k: 'g:dusk', name: 'dusk', grad: ['#3b3a6b', '#c8878b'], ink: '#fffdf6', accent: '#e0738a' },
{ k: 'g:midnight', name: 'midnight', mesh: ['#1f1d2e', [[0.2, 0.25, '#5b3f8c'], [0.85, 0.8, '#c8878b'], [0.8, 0.15, '#2b4f6b']]], ink: '#fffdf6', accent: '#f4a9b6' },
{ k: 'g:berry', name: 'berry', grad: ['#f4a9b6', '#9b6ad1'], ink: '#fffdf6', accent: '#5b3a8f' },
{ k: 'g:snow', name: 'fresh snow', mesh: ['#eef6fb', [[0.2, 0.2, '#cfe8f5'], [0.8, 0.85, '#ffffff'], [0.85, 0.12, '#b9d9ee']]], ink: '#24435e', accent: '#4f86b5' },
{ k: 'g:alpine', name: 'alpine', grad: ['#1f3a5a', '#4f7fa8', '#cfe8f5'], ink: '#fffdf6', accent: '#ffd5d8' },
{ k: 'g:forest', name: 'forest', grad: ['#2f4a3a', '#5f7f5a', '#DCE5D2'], ink: '#fffdf6', accent: '#FFF0C4' },
{ k: 'g:space', name: 'deep space', mesh: ['#0e1022', [[0.2, 0.2, '#2b2f6b'], [0.8, 0.85, '#5b3f8c'], [0.85, 0.15, '#1b4a6b']]], ink: '#fffdf6', accent: '#ffb199' },
{ k: 'g:gold', name: 'gold', grad: ['#2b2233', '#6b4d2e', '#d9b56b'], ink: '#fffdf6', accent: '#f3d58c' },
{ k: 'g:navy', name: 'navy & gold', grad: ['#22385c', '#2f4a73'], ink: '#fffdf6', accent: '#e6cf8f', navy: '#22385c', gold: '#b8903f', paper: '#f4ecd9' },
{ k: 'g:burgundy', name: 'burgundy', grad: ['#5a1f2b', '#7a2e3b'], ink: '#fffdf6', accent: '#e6cf8f', navy: '#5a1f2b', gold: '#b8903f', paper: '#f6efe3' },
{ k: 'g:forestpro', name: 'hunter green', grad: ['#1f3b2f', '#2e5240'], ink: '#fffdf6', accent: '#e6cf8f', navy: '#1f3b2f', gold: '#b08a3c', paper: '#f3efe2' },
{ k: 'g:onyx', name: 'onyx', grad: ['#141419', '#26262e'], ink: '#fffdf6', accent: '#e6cf8f', deep: '#141419', navy: '#141419', gold: '#c9a24c', paper: '#f4efe4' },
{ k: 'f:mustard', name: 'mustard', fill: '#e9b64a', ink: '#1d1a16', accent: '#fffdf6', accent2: '#c8432f' },
{ k: 'f:cream', name: 'diner cream', fill: '#f6efdc', ink: '#1f2a4a', accent: '#e8602c', accent2: '#f2c230', navy: '#1f2a4a' },
{ k: 'f:blush', name: 'blush', fill: '#fbdfe2', ink: '#4E4440', accent: '#e2354f', accent2: '#f2c230', deep: '#7a2a91' },
{ k: 'f:mint', name: 'mint sky', fill: '#b3e6dd', ink: '#2b3a55', accent: '#6fa8b8', accent2: '#fbe08a' },
{ k: 'f:sage', name: 'sage', fill: '#a7c4ad', ink: '#fffdf6', accent: '#c64b3c', accent2: '#FFF0C4' },
{ k: 'f:chalk', name: 'chalkboard', fill: '#23211f', ink: '#fffdf6', accent: '#e2354f', accent2: '#f2c230' },
{ k: 'f:riso', name: 'riso pink', fill: '#f7d3e0', ink: '#4E4440', accent: '#f2a9c9', accent2: '#2a43a0', deep: '#2a43a0' },
{ k: 'f:fiesta', name: 'fiesta', fill: '#f4a51c', ink: '#fffdf6', accent: '#b8322a', accent2: '#3fb6c6' },
{ k: 'f:ink', name: 'ink & pop', fill: '#26232a', ink: '#fffdf6', accent: '#f06ca5', accent2: '#f5b82e' },
{ k: 'f:paleblue', name: 'pale blue', fill: '#c4e1ea', ink: '#1f1d2e', accent: '#4a4fe0', accent2: '#e8602c' },
{ k: 'f:lilac', name: 'lilac', fill: '#2a2533', ink: '#fffdf6', accent: '#d6b8ff', accent2: '#f7f08a' }
];
export const PHS: FlyBg[] = [["leaves", "leaves"], ["sunset", "sunset"], ["river", "river"], ["crowd", "peoples"], ["concert", "concert"], ["costume", "costume"], ["pumpkin", "pumpkin"], ["street", "street"], ["tree", "tree"], ["jump", "jump"], ["food", "cheesecake"]]
  .map(([name, f], i) => ({ k: "p:" + i, name, photo: "/demo/" + f + ".jpg", ink: "#fffdf6", accent: "#c8878b" }));
export const PAL = ['#ffd5d8', '#f2a9b0', '#c8878b', '#b9f0f9', '#7fd3e2', '#e3d9ff', '#9b6ad1', '#FFF0C4', '#ffb199', '#DCE5D2', '#4E4440', '#1f1d2e'];
const row = ([id, name, tpl, bg, fx, font]: any[]): FlyPreset => ({ id, name, tpl, bg, fx, font: font || "" });
const PRESETS_RAW: any[] = [['meraki', 'stacked doodle', 'stacked', 'f:blush', { grain: true }], ['woodcut', 'woodcut fest', 'woodcut', 'f:fiesta', {}], ['diner', 'diner', 'diner', 'f:cream', { grain: true }], ['riso', 'riso circle', 'riso', 'f:riso', {}], ['repeat', 'repeat + doodle', 'repeat', 'f:blush', {}], ['editorial', 'editorial', 'editorial', 'f:mustard', { grain: true }], ['chalk', 'chalkboard', 'chalk', 'f:chalk', {}], ['frame', 'handwritten frame', 'frame', 'f:sage', { grain: true }], ['pattern', 'pattern letters', 'pattern', 'f:ink', {}], ['vertical', 'vertical gig', 'vertical', 'f:lilac', {}], ['stripes', 'stripes', 'stripes', 'g:dusk', {}], ['sky', 'open air', 'sky', 'f:mint', {}], ['dashes', 'talk', 'dashes', 'f:paleblue', {}], ['pastel', 'pastel pop', 'bold', 'g:cotton', { wave: true }], ['vintage', 'vintage', 'vintage', 'p:1', {}], ['notebook', 'notebook', 'notebook', 'g:cotton', {}], ['sunset', 'sunset poster', 'poster', 'g:sunset', { sparkles: true }],
['midnight', 'midnight', 'sticker', 'g:midnight', { dots: true, duck: true }], ['ticket', 'ticket stub', 'ticket', 'g:lagoon', { wave: true, tape: true }], ['berry', 'berry', 'bold', 'g:berry', { sparkles: true }], ['peach', 'peach note', 'poster', 'g:peach', {}, 'hand'],
['schedule', 'schedule', 'schedule', 'g:lagoon', {}], ['matcha', 'matcha', 'minimal', 'g:matcha', {}, 'serif'], ['dusk', 'dusk', 'ticket', 'g:dusk', {}], ['photo', 'photo sticker', 'sticker', 'p:2', { tape: true }],
['concert', 'concert', 'bold', 'p:5', { dots: true }], ['lagoon', 'lagoon', 'poster', 'g:lagoon', { sparkles: true }], ['quiet', 'quiet photo', 'minimal', 'p:0', {}], ['duck', 'rally duck', 'bold', 'g:sunset', { duck: true, wave: true }]];
export const PRESETS: FlyPreset[] = PRESETS_RAW.map(row);
const THEMES_RAW: Record<string, [string, any[]]> = {
winter: ['winter', [['w1', 'snow day', 'poster', 'g:snow', { snow: true }], ['w2', 'alpine vintage', 'vintage', 'g:alpine', { snow: true }], ['w3', 'lift ticket', 'ticket', 'g:snow', { tape: true, snow: true }], ['w4', 'après', 'bold', 'g:alpine', { snow: true, sparkles: true }, 'hand'], ['w5', 'night skiing', 'sticker', 'g:midnight', { snow: true }], ['w6', 'trail map', 'notebook', 'g:snow', {}]]],
space: ['space', [['s1', 'launch', 'poster', 'g:space', { sparkles: true }], ['s2', 'orbit', 'sticker', 'g:space', { dots: true }], ['s3', 'mission patch', 'ticket', 'g:midnight', { sparkles: true }], ['s4', 'star chart', 'minimal', 'g:space', { sparkles: true }, 'serif'], ['s5', 'countdown', 'bold', 'g:dusk', { dots: true }], ['s6', 'blueprint', 'notebook', 'g:lagoon', {}]]],
founders: ['startup', [['b1', 'pitch night', 'minimal', 'g:midnight', {}], ['b2', 'keynote', 'poster', 'g:dusk', {}], ['b3', 'founders', 'bold', 'g:lagoon', { dots: true }], ['b4', 'memo', 'notebook', 'g:cotton', {}], ['b5', 'demo day', 'ticket', 'g:gold', { tape: true }], ['b6', 'clean', 'minimal', 'g:matcha', {}, 'serif']]],
run: ['run club', [['r1', 'glow run', 'bold', 'g:midnight', { sparkles: true }], ['r2', 'race bib', 'ticket', 'g:sunset', {}], ['r3', 'trail', 'vintage', 'g:forest', {}], ['r4', 'pace', 'poster', 'g:lagoon', { wave: true }], ['r5', 'sunrise', 'minimal', 'g:peach', {}], ['r6', 'long run', 'schedule', 'g:matcha', {}]]],
greek: ['greek life', [['k1', 'rush week', 'bold', 'g:berry', { sparkles: true }], ['k2', 'formal', 'minimal', 'g:gold', {}, 'serif'], ['k3', 'philanthropy', 'poster', 'g:peach', {}], ['k4', 'bid day', 'sticker', 'g:cotton', { tape: true }], ['k5', 'letters', 'vintage', 'g:midnight', {}], ['k6', 'rush calendar', 'schedule', 'g:gold', {}]]],
pro: ['professional', [['p1', 'gala · navy & gold', 'gala', 'g:navy', {}], ['p2', 'gala · burgundy', 'gala', 'g:burgundy', {}], ['p3', 'certificate', 'certificate', 'g:navy', {}], ['p4', 'corporate', 'corporate', 'g:navy', {}], ['p5', 'art deco', 'deco', 'g:onyx', {}], ['p6', 'gala · hunter', 'gala', 'g:forestpro', {}], ['p7', 'corporate · green', 'corporate', 'g:forestpro', {}], ['p8', 'certificate · wine', 'certificate', 'g:burgundy', {}], ['p9', 'deco keynote', 'deco', 'g:onyx', { sparkles: true }]]],
outdoors: ['outdoors', [['o1', 'trailhead', 'vintage', 'g:forest', {}], ['o2', 'campfire', 'poster', 'g:dusk', { sparkles: true }], ['o3', 'field notes', 'notebook', 'g:matcha', {}], ['o4', 'summit', 'bold', 'g:forest', {}], ['o5', 'golden hour', 'minimal', 'g:sunset', {}], ['o6', 'river day', 'ticket', 'g:lagoon', { wave: true }]]]
};
export const THEMES: Record<string, { label: string; looks: FlyPreset[] }> = Object.fromEntries(Object.entries(THEMES_RAW).map(([k, [label, rows]]) => [k, { label, looks: rows.map(row) }]));
export const ALL_LOOKS: FlyPreset[] = [...Object.values(THEMES).flatMap((t) => t.looks.map((l) => ({ ...l, theme: t.label }))), ...PRESETS.map((p) => ({ ...p, theme: "more looks" }))];
export const SEARCH_WORDS: Record<string, string> = { formal: 'gala certificate deco corporate', fancy: 'gala deco certificate', retro: 'vintage', snow: 'winter snow', party: 'sparkles bold sticker', simple: 'minimal clean', handwritten: 'hand notebook', dark: 'midnight onyx space' };

/** Which themed set fits an org, from its name and what it says about itself. Null when nothing stands out. */
export function themeFor(org?: { name?: string | null; category?: string | null; description?: string | null } | null): string | null {
  if (!org) return null;
  const t = `${org.name ?? ""} ${org.category ?? ""} ${org.description ?? ""}`.toLowerCase();
  const has = (re: RegExp) => re.test(t);
  if (has(/\b(ski|snowboard|snow|hockey|figure skat|curling|winter)/)) return "winter";
  if (has(/\b(rocket|astro|space|robot|aero|satellite|physics|drone)/)) return "space";
  if (has(/\b(run|running|track|cross country|triathlon|cycling|marathon|fitness|crew|rowing|swim)/)) return "run";
  if (has(/\b(fraternity|sorority|greek|panhel|ifc|rush)\b|\b(alpha|beta|gamma|delta|epsilon|zeta|theta|kappa|lambda|sigma|tau|phi|chi|psi|omega|pi)\b.*\b(alpha|beta|gamma|delta|epsilon|zeta|theta|kappa|lambda|sigma|tau|phi|chi|psi|omega|pi|mu|nu|xi)\b/)) return "greek";
  if (has(/\b(outing|hik|climb|outdoor|camp|trail|paddle|kayak|fishing|garden|sustainab|environment)/)) return "outdoors";
  if (has(/\b(consult|financ|invest|business|society of|honor|pre-?law|pre-?med|professional|engineers|ieee|acm|career|alumni|senate|union|government)/)) return "pro";
  if (has(/\b(entrepreneur|startup|founder|venture|hack|product|design|coding|developer)/)) return "founders";
  return null;
}
