// On a phone the toast simply sits over the app.
import type { ReactNode } from "react";
export function ToastLayer({ children }: { children: ReactNode }) { return <>{children}</>; }
