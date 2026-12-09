/** A school's part of a link: its short name, lowercased, letters and digits only ("Rally U" → rallyu). Links never
 *  have spaces. Matches public.school_key on the server. */
export const schoolKey = (s?: string | null) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
