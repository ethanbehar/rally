// Data access. Screens call these through React Query hooks (src/hooks/data.ts), usually as `api.something()`.
// The code lives in ./api/, one file per area; this file only re-exports it, so `import * as api from "@/lib/api"`
// keeps working everywhere. Add new functions to the file for their area (or a new one, and list it here).
export * from "./api/core";
export * from "./api/people";
export * from "./api/admin";
export * from "./api/feed";
export * from "./api/events";
export * from "./api/orgs";
export * from "./api/chat";
export * from "./api/money";
export * from "./api/campus";
export * from "./api/biz";
export * from "./api/creators";
