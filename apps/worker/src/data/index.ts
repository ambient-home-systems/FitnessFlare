// What the rest of the Worker may import from data/. Nothing outside data/
// imports from data/core/ directly: the lint rule, the types and
// `pnpm check:data` all refuse it (implementation plan §4.6).
//
// Repositories and `openProfile()` are added here by T0.8. Every repository
// function takes a scope.

export { authAdapter } from "./core/auth-adapter";
export { type AppBindings, appBindings } from "./core/bindings";
export type { Database } from "./core/database";
