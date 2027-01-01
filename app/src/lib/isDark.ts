/** Whether a background is a dark one. By how bright it is, not by matching the app's exact cream: a computer's side
 *  panels are deeper creams, and a page can bring its own paper. */
export const isDark = (bg: string) => /^#[0-9a-f]{6}$/i.test(bg) && parseInt(bg.slice(1, 3), 16) * 0.3 + parseInt(bg.slice(3, 5), 16) * 0.59 + parseInt(bg.slice(5, 7), 16) * 0.11 < 120;
