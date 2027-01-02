// The in-app share popup, from anywhere: sharing a link opens it for anyone signed in. Other apps and copying are in it.
import type { Shareable } from "@/components/ShareSheet";
export const shareHost = { open: null as ((x: Shareable) => void) | null };
