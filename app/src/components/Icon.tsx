import Svg, { Path } from "react-native-svg";

import { fx } from "@/lib/theme";
// Stroke icons as single path strings (same set as the prototype).
// One icon per action, everywhere: open → "open" (the arrow up and to the right) · share outside rally → "share" ·
// send to a friend inside rally → "send" · copy a link → "link" · copy text → "copy" · report → "flag" ·
// mute → "bellOff" · more → "more" · add a person → "addfriend".
export const I = {
  back: "M15 18l-6-6 6-6",
  undo: "M8 14L3.5 9.5 8 5M3.5 9.5H15a5.5 5.5 0 0 1 0 11h-4",
  redo: "M16 14l4.5-4.5L16 5M20.5 9.5H9a5.5 5.5 0 0 0 0 11h4",
  chevron: "M9 6l6 6-6 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  mail: "M6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9A2.5 2.5 0 0 1 6.5 5zM4.6 7.2l6.3 4.6a1.9 1.9 0 0 0 2.2 0l6.3-4.6",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  // a paper plane with soft corners
  send: "M20.3 3.7L4.2 9.4a.9.9 0 0 0-.1 1.6l6.2 3a1 1 0 0 1 .5.5l3 6.2a.9.9 0 0 0 1.6-.1L20.9 4.6a.7.7 0 0 0-.6-.9zM10.9 13.1L15 9",
  // home: the house, with a small arched door instead of the dot (empty looked unfinished, Dec 22)
  home: "M3.8 10.2L10.7 4.6a2 2 0 0 1 2.6 0l6.9 5.6M5.8 9v9.2a2 2 0 0 0 2 2h8.4a2 2 0 0 0 2-2V9M12 16.4a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  folderIn: "M3.5 7.5A1.8 1.8 0 0 1 5.300 5.700H9.500l2 2.300h7.200a1.800 1.800 0 0 1 1.800 1.800v7.400a1.800 1.800 0 0 1-1.800 1.800H5.300a1.800 1.800 0 0 1-1.800-1.800V7.500zM8.300 13.500h7M12.600 10.800l2.700 2.700-2.700 2.700",
  person: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21v-1a7 7 0 0 1 14 0v1",
  social: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  crop: "M7 2.500v14.500h14.500M2.500 7H17v14.500",
  expand: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  // a box with an arrow leaving its corner: this opens somewhere outside rally
  external: "M14 4h6v6M20 4l-9 9M18 13.500V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.500",
  walk: "M13.5 5.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zM9.5 22l2-6.5-2.5-2.5 1.2-5.2 3.3 2.7 3 1.2M7 12.5l3.2-4.7M14.5 22l-1.2-5.2-1.6-1.6",
  // interests (Dec 11): each interest pill gets a small picture of what it is (src/lib/interestIcons.ts)
  music: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  dumbbell: "M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11",
  coffee: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c0 1 1 1.5 1 2.5M12 3.5c0 1 1 1.5 1 2.5",
  game: "M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L14.5 14h-5l-1.1 1.8A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4zM7.5 11.5v3M6 13h3M15.5 12.5h.01M17.5 14h.01",
  code: "M8.5 7L4 12l4.5 5M15.5 7L20 12l-4.5 5M13.5 5l-3 14",
  book: "M4.5 5.5A2 2 0 0 1 6.5 4H19v14H6.5a2 2 0 0 0-2 2V5.5zM4.5 19.5a2 2 0 0 1 2-1.5H19v3H6.5a2 2 0 0 1-2-1.5z",
  mountain: "M3 19l6.5-11 4 6.5 2-3L21 19H3zM8.2 10.2l1.3 1.3 1.3-1.3",
  ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5l4 2.8-1.5 4.7h-5L8 10.3l4-2.8zM12 3v4.5M16 10.3l4.4-1.4M14.5 15l2.7 3.8M9.5 15l-2.7 3.8M8 10.3L3.6 8.9",
  palette: "M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.9 1.8-1.8 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.3 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.7-4-6.7-9-6.7zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01M17 11h.01",
  film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
  plane: "M21 15.5l-8-4.5V5.5a1.5 1.5 0 0 0-3 0V11l-7 4.5V17l7-2v3.5L8 20v1.5l3.5-1 3.5 1V20l-2-1.5V15l8 2z",
  leaf: "M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19c2.5-3.5 5.5-6 9-8",
  fork: "M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 21V3c-2 0-3.5 2-3.5 5.5S15 13 17 13",
  // a pin standing in a ring on the ground: what's around you, not one spot (the campus tab)
  // campus: a pin over a ring on the ground. the ring stops well clear of the pin on both sides
  nearby: "M12 15s-4.300-3.700-4.300-7.200a4.300 4.300 0 1 1 8.600 0c0 3.500-4.300 7.200-4.300 7.200zM12 9.300a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM6.400 15.900C4.300 16.500 3 17.300 3 18.200 3 19.800 7 21 12 21s9-1.200 9-2.800c0-.900-1.300-1.700-3.400-2.300",
  // the campus tab: the same pin on its ring, without the dot inside the pin (Dec 24)
  campus: "M12 15s-4.300-3.700-4.300-7.200a4.300 4.300 0 1 1 8.600 0c0 3.500-4.300 7.200-4.300 7.200zM6.400 15.900C4.300 16.500 3 17.300 3 18.200 3 19.800 7 21 12 21s9-1.200 9-2.800c0-.900-1.300-1.700-3.400-2.300",
  pin: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  cal: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  check: "M5 12.5l4.5 4.5L19 7.5",
  dollar: "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  // a soft rounded bubble with a little tail, not a square box
  chat: "M7.5 4.5h9A4 4 0 0 1 20.5 8.5v4.5a4 4 0 0 1-4 4h-4.3L8 20.4v-3.4h-.5a4 4 0 0 1-4-4V8.5a4 4 0 0 1 4-4z",
  // a direct message: two bubbles, a conversation (comments keep the single bubble). after Lucide, ISC licence
  dm: "M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1",
  // asking about something: the chat bubble with a small question mark in it
  ask: "M7.5 4.5h9A4 4 0 0 1 20.5 8.5v4.5a4 4 0 0 1-4 4h-4.3L8 20.4v-3.4h-.5a4 4 0 0 1-4-4V8.5a4 4 0 0 1 4-4zM10.4 9.1a1.7 1.7 0 1 1 2.4 1.6c-.5.25-.8.6-.8 1.2M12 14.1h.01",
  save: "M6 3h12v18l-6-4-6 4z",
  eyeoff: "M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  list: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  bank: "M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18",
  upload: "M12 15V3M7 8l5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
  // a clipboard: paste
  copy: "M9 4h6v3H9zM8 5.500H6.500A1.500 1.500 0 0 0 5 7v12.500A1.500 1.500 0 0 0 6.500 21h11a1.500 1.500 0 0 0 1.500-1.500V7a1.500 1.500 0 0 0-1.500-1.500H16",
  // an arrow down onto a line: save a copy to this phone
  download: "M12 4v11M7 10.500l5 5 5-5M5 20h14",
  share: "M22 3L10.5 13.5M22 3l-7 19-4.5-8.5L2 9z",
  grid: "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  // rally's own bug and ideas button. a flag is only ever reporting a person, a club or something they posted
  bug: "M7.8 11a4.2 4.2 0 0 1 8.4 0v4.5a4.2 4.2 0 0 1-8.4 0zM10 7.1L8.3 4.5M14 7.1l1.7-2.6M7.8 13.2H4M16.2 13.2H20M8 10L5.2 8M16 10l2.8-2M8 16.8l-2.8 2M16 16.8l2.8 2M12 11.5v8",
  flag: "M5 21V4M5 4.5c3-1.8 6 1.8 9 0s5-1 5-1v9s-2-.8-5 1-6-1.8-9 0",
  bell: "M18 16v-5a6 6 0 0 0-12 0v5l-2 2h16zM10 21h4",
  // settings: nearly a circle, its edge in ten slight waves
  // a clipboard with a gear: settings for an org, so it never looks like your own settings
  briefcase: "M5 7.500h14a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2zM8.500 7.500V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.500M3 12.500c2.800 1.300 5.800 2 9 2s6.200-.7 9-2M12 13.200v2.600",
  orgGear: "M8.4 21H4.3A2 2 0 0 1 2.3 19V6A2 2 0 0 1 4.3 4H6M12.8 4H14.5A2 2 0 0 1 16.5 6V6.6M7.2 2.3H11.6A1.2 1.2 0 0 1 12.8 3.5V4.6A1.2 1.2 0 0 1 11.6 5.8H7.2A1.2 1.2 0 0 1 6 4.6V3.5A1.2 1.2 0 0 1 7.2 2.3ZM5.8 10.2H9M5.8 14.4H7.4M14.40 11.16L14.73 9.62L17.07 9.62L17.40 11.16L17.84 11.34L19.16 10.48L20.82 12.14L19.96 13.46L20.14 13.90L21.68 14.23L21.68 16.57L20.14 16.90L19.96 17.34L20.82 18.66L19.16 20.32L17.84 19.46L17.40 19.64L17.07 21.18L14.73 21.18L14.40 19.64L13.96 19.46L12.64 20.32L10.98 18.66L11.84 17.34L11.66 16.90L10.12 16.57L10.12 14.23L11.66 13.90L11.84 13.46L10.98 12.14L12.64 10.48L13.96 11.34ZM14.00 15.4a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0",
  gear: "M10.13 5.25L10.38 2.54L13.62 2.54L13.87 5.25L15.45 5.91L17.54 4.16L19.84 6.46L18.09 8.55L18.75 10.13L21.46 10.38L21.46 13.62L18.75 13.87L18.09 15.45L19.84 17.54L17.54 19.84L15.45 18.09L13.87 18.75L13.62 21.46L10.38 21.46L10.13 18.75L8.55 18.09L6.46 19.84L4.16 17.54L5.91 15.45L5.25 13.87L2.54 13.62L2.54 10.38L5.25 10.13L5.91 8.55L4.16 6.46L6.46 4.16L8.55 5.91ZM8.9 12a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  layers: "M12 3l9 4.8-9 4.8-9-4.8zM3 12.2l9 4.8 9-4.8M3 16.6l9 4.8 9-4.8",
  // a letter: words
  type: "M5 7V4.500h14V7M12 4.500v15M9 19.500h6",
  // the two screens a page is looked at on
  mobile: "M8 2.5h8A1.5 1.5 0 0 1 17.500 4v16a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 20V4A1.500 1.500 0 0 1 8 2.500zM10.500 18.500h3",
  laptop: "M6 5h12a1 1 0 0 1 1 1v9H5V6a1 1 0 0 1 1-1zM2.500 19h19",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  signout: "M10 4H6a1.500 1.500 0 0 0-1.500 1.500v13A1.500 1.500 0 0 0 6 20h4M15 8l4 4-4 4M19 12H10",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6",
  megaphone: "M3 11l18-5v12L3 14zM11.6 16.8a3 3 0 1 1-5.8-1.6",
  verified: "M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.9-3.1 3.2.3z",
  sun: "M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400",
  moon: "M20.500 14.200A8.500 8.500 0 1 1 9.800 3.500a7 7 0 0 0 10.700 10.700z",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  // hide / not interested: the eye with a line through it (after Lucide, ISC licence)
  eyeOff: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49M14.084 14.158a3 3 0 0 1-4.242-4.242M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143M2 2l20 20",
  // mute: the bell with a line through it (after Lucide, ISC licence)
  bellOff: "M10.268 21a2 2 0 0 0 3.464 0M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742M2 2l20 20M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  tool: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z",
  heart: "M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 6.1-8.5 11.2-8.5 11.2z",
  shrug: "M2.5 7.5l3 4.5h3.2M21.5 7.5l-3 4.5h-3.2M8.7 12c.9-.7 2-1 3.3-1s2.4.3 3.3 1M9.2 12.3L8.6 20.5M14.8 12.3l.6 8.2M12 4.6a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8z",
  // a fist on its side, thumb straight out: "it was ok"
  fist: "M11 7h9V4h-9zM11 7l-8 4a2.2 2.2 0 0 0 2.6 2.2L9 12.6V19a2 2 0 0 0 2.3 2l7-1.2A2 2 0 0 0 20 17.8V7M12.6 13v7M16.2 12.6v6.9",
  // two hands shaking (shape after Lucide, ISC licence)
  handshake: "m11 17 2 2a1 1 0 1 0 3-3M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4M21 3l1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8",
  thumb: "M7 11v9H4v-9zM7 11l4-8a2.2 2.2 0 0 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7",
  // a raised hand, "i'll take it": the claim button on any task (the handshake is the favour kind)
  // one outline, no separate fingers, so it carries the same weight as send and chat beside it (Dec 20)
  // (it was a hand: first with every finger, too busy; then a mitten, which looked wrong. a tick in a ring says
  // "i'll take it" with the same weight as send and chat, Dec 20)
  // a rounded square with a big loose tick that breaks out of its corner: rally's own mark for "i'll take it"
  // a person with both arms up, "me, i'll take it": one outline, head joined to the body, arms with width (Dec 20)
  // a bulletin-board pushpin, leaning: pinned chats (the map pin read as "a place")
  pushpin: "M15.2 3.6L19.8 7.4L15.6 11.1L16.1 15.7L14.9 17.1L6.5 10.0L7.7 8.6L12.2 8.3zM10.7 13.5L6.5 18.5",
  hand: "M12 5.500a3.300 3.300 0 0 1 2.800 5l.700.800 3.100-4.300a1.700 1.700 0 0 1 2.800 2l-4.400 6.200v3.300a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-3.300L2.600 9a1.700 1.700 0 0 1 2.800-2l3.100 4.300.700-.800A3.300 3.300 0 0 1 12 5.500z",
  // plans: a map pin with a second one behind it, up and to the right, mostly hidden: drawn the way the social
  // tab's two people are (Dec 22, third try: the dotted path was too small to read)
  // saved by itself: a cloud with a check in it, or going up
  saved: "M7 19a4.500 4.500 0 0 1-.6-8.960A6 6 0 0 1 18 9.500a4.800 4.800 0 0 1-.8 9.500zM9.200 13.800l2.200 2.200 3.900-4.200",
  saving: "M7 19a4.500 4.500 0 0 1-.6-8.960A6 6 0 0 1 18 9.500a4.800 4.800 0 0 1-.8 9.500zM12 16.500v-5M9.800 13.400L12 11.200l2.200 2.200",
  archive: "M3.500 4.500h17v4h-17zM5 8.500v11h14v-11M9.500 12.500h5",
  rocket: "M9 20.500c-3.600-3.900-5.500-6.900-5.500-10a5.500 5.500 0 0 1 11 0c0 3.100-1.900 6.100-5.500 10zM9 12.300a1.900 1.900 0 1 0 0-3.800 1.900 1.900 0 0 0 0 3.800zM15.200 3.300a4.600 4.600 0 0 1 5.600 4.500c0 2.300-1.300 4.600-3.800 7.400",
  // a stack of albums, like the collections tab in Photos: one card with the edges of two more above it
  album: "M5 10h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM5.500 7h13M8 4h8",
  // a picture from your library (not the camera): a frame, a sun and a hill
  image: "M5.500 4h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM15.200 10.300a1.600 1.600 0 1 0 0-3.200 1.600 1.600 0 0 0 0 3.200zM3.500 16.500l5-5 6 6M13 15.500l2.500-2.300 5 4.800",
  // unread: a speech bubble with a dot at its corner (the way Messages marks it)
  unread: "M13.800 4.300A7.600 7.600 0 0 0 5.400 15.300L4 19.500l4.600-1.500a7.600 7.600 0 0 0 11-8.200M18.600 7.300a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400z",
  // an instant camera: a wide body, a big lens, the shutter dot and the viewfinder bump (no print under it, Dec 22)
  polaroid: "M5.500 4.500h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM12 15.900a3.400 3.400 0 1 0 0-6.800 3.400 3.400 0 0 0 0 6.800zM16.700 7.600h1.300",
  board: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 10h8M8 14h8",
  hash: "M5 9.2h14.5M4.5 14.8h14.5M10 4.5L8.6 19.5M15.4 4.5L14 19.5",
  smile: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.2 14.2a4.6 4.6 0 0 0 7.6 0M9 9.5h.01M15 9.5h.01",
  reply: "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6v1",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  poll: "M5 20V10M12 20V4M19 20v-7",
  dropper: "M13.5 6.500l4 4M15 8l-8.200 8.200-.8 3.300-1.500 1M15 8l2.400-2.400a1.900 1.900 0 0 1 2.700 2.700L17.700 10.700M6.800 16.200l3-.2 6.700-6.700",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z",
  shield: "M12 3l7.5 3v5.5c0 4.6-3.1 8.3-7.5 9.5-4.4-1.2-7.500-4.900-7.500-9.500V6z",
  cap: "M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.4 2.7 2.8 6 2.8s6-1.400 6-2.800v-4.500M22 9v5",
  menu: "M4 7h16M4 12h16M4 17h16",
  chart: "M5 20V11M12 20V5M19 20v-7",
  lock: "M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11",
  // two tracks with a knob on each: settings, drawn our way
  tune: "M4 8h8M18 8h2M4 16h2M12 16h8M15 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM17.500 17.500H20V20h-2.500z",
  addfriend: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M19 8v6M16 11h6",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.2 12h17.6M12 3.2c2.4 2.5 3.6 5.5 3.6 8.8s-1.2 6.3-3.6 8.8c-2.4-2.5-3.6-5.5-3.6-8.8S9.600 5.700 12 3.200z",
  // you're friends: the same person with a check beside them
  isfriend: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 11.5l2 2 4-4.5",
  compose: "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.4 2.6a2 2 0 0 1 2.8 2.8L12 14.600 8 15.500 8.900 11.500z",
  open: "M7 17L17 7M8.5 7H17v8.5",
  edit: "M14.5 5.5l4 4M4 20l4.6-1 10.9-10.9a2.1 2.1 0 0 0-3-3L5.6 16 4 20z",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  idcard: "M2.5 5h19v14h-19zM8.5 13.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM5.2 16.2c.7-1.6 1.9-2.4 3.3-2.4s2.6.8 3.3 2.4M14 10h4.5M14 13.5h3",
};
export type IconName = keyof typeof I;

/** icons that are drawn filled in everywhere unless a caller asks for the outline (Dec 21): the ones that sit beside
 *  a name in a list, where a filled shape reads cleaner than a thin outline. icons that fill to show a state (a
 *  heart, a star, a bookmark) are not here: their outline is the "off" look */
// emptied Dec 21 (evening): Ethan preferred the outlines. icons fill only where a caller passes `solid` (the pushpin on pinned chats)
const FILLED = new Set<string>([]);

/** `solid` fills the outline in: closed shapes are coloured in (a shape inside a shape stays a hole, so a camera
 *  keeps its lens and a map pin its dot), open lines stay lines (a lock's shackle, a pushpin's needle). */
export function Icon({ name, d, size = 18, color = fx.ink, stroke = 2.2, fill = "none", solid }: { name?: IconName; d?: string; size?: number; color?: string; stroke?: number; fill?: string; solid?: boolean }) {
  const path = d ?? (name ? I[name] : "");
  if (solid ?? (!!name && !d && fill === "none" && FILLED.has(name))) {
    const parts = path.split(/(?=M)/);
    const shut = parts.filter((x) => /z\s*$/i.test(x)).join(""), open = parts.filter((x) => !/z\s*$/i.test(x)).join("");
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={Math.min(stroke, 1.8)} strokeLinecap="round" strokeLinejoin="round">
        {shut ? <Path d={shut} fill={color} fillRule="evenodd" /> : null}
        {open ? <Path d={open} fill="none" strokeWidth={stroke} /> : null}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={fill === "none" ? color : "none"} strokeWidth={name === "orgGear" ? Math.min(stroke, 1.6) : name === "gear" ? Math.min(stroke, 1.8) : stroke} strokeLinecap="round" strokeLinejoin="round">
      <Path d={path} fill={fill === "none" ? "none" : color} />
    </Svg>
  );
}
