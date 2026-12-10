// What kind of post something is, guessed from its words (the post tab picks it as you type).
export type PType = "ask" | "psa" | "shoutout" | "sell" | "service" | "wish" | "place" | "deal" | "opening";
export const LISTING: PType[] = ["sell", "service", "wish", "place", "deal", "opening"];
/** The type a post most likely is, from its words. Specific ones first; null when nothing stands out. */
export function guessType(text: string): PType | null {
  const t = text.toLowerCase();
  if (!t.trim()) return null;
  if (/\b(shout ?out|thank you|thanks to|huge thanks|big thanks|appreciate)\b/.test(t)) return "shoutout";
  if (/\b(selling|for sale|obo|sublet(ting)?|getting rid of)\b/.test(t)) return "sell";
  if (/\b(\d+ ?% off|student discount|discount|bogo|half off|promo)\b/.test(t)) return "deal";
  if (/\b(hiring|internships?|now accepting|applications? (are )?(open|due)|apply by|research (position|assistant)|paid position|we'?re recruiting)\b/.test(t)) return "opening";
  if (/\b(tutoring|i tutor|haircuts?|cutting hair|braids|nails|lashes|headshots|photoshoots?|i can (fix|cut|do|teach|edit)|offering)\b/.test(t)) return "service";
  if (/\b((rpi|campus|school|they) should|we need a|wish (we|there|the|rpi)|why (isn'?t|is there no)|bring back)\b/.test(t)) return "wish";
  if (/\b(study spot|hidden gem|new (spot|cafe|café|restaurant|place)|underrated (spot|place))\b/.test(t)) return "place";
  if (/\b(psa|heads up|lost|found|closed|closing|cancell?ed|delayed|detour|power('?s)? out|free)\b/.test(t)) return "psa";
  if (/\?|\b(anyone|does anybody|where can|how do|recommend|looking for)\b/.test(t)) return "ask";
  return null;
}
