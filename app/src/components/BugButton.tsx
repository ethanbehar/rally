// Something broke, or could be better: one press from your own page (and from the strip on a computer). It sends which screens you
// were just on and any error with it, so "it didn't work" is enough. Shaking the phone isn't how, because a web app on an iPhone has
// to ask to feel it move first.
import { useState } from "react";
import { SuggestSheet } from "@/components/SuggestSheet";

export const useBug = () => { const [open, setOpen] = useState(false); return { show: () => setOpen(true), sheet: <SuggestSheet open={open} onClose={() => setOpen(false)} start="bug" only={["bug", "app"]} /> }; };
