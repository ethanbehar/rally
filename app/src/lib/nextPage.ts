// "send me back here once I'm signed in." A public page (a claim link, a creator's page) remembers itself before
// sending someone to sign up; the app opens it again as soon as they have an account. Only our own claim and
// creator pages can be remembered, and only for two days.
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "rally.next";
const OK = /^\/(claim|c)\/[A-Za-z0-9._-]{1,80}$/;
export const rememberNext = (path: string) => { if (OK.test(path)) AsyncStorage.setItem(KEY, JSON.stringify({ to: path, at: Date.now() })).catch(() => {}); };
export const takeNext = async (): Promise<string | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEY); if (!raw) return null;
    await AsyncStorage.removeItem(KEY);
    const v = JSON.parse(raw) as { to: string; at: number };
    return OK.test(v.to) && Date.now() - v.at < 2 * 86400000 ? v.to : null;
  } catch { return null; }
};

/** The claim code someone is holding while they sign up (they pressed "claim" signed out, and we remembered the page).
 *  It rides along with the sign-up so a club officer can make an account before launch. Reading it doesn't use it up. */
export const pendingClaim = async (): Promise<string | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEY); if (!raw) return null;
    const v = JSON.parse(raw) as { to: string; at: number };
    const m = /^\/claim\/([A-Za-z0-9._-]{1,80})$/.exec(v.to);
    return m && Date.now() - v.at < 2 * 86400000 ? m[1] : null;
  } catch { return null; }
};
