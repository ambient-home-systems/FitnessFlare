import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { validateScene } from "./mock/scenes";
import { HoldingPage, NotFoundPage } from "./pages/HoldingPage";

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});

// Until T0.12 connects the approved screens, the app's address shows only its
// name. No screen is connected to data before the owner approves its mock.
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HoldingPage,
});

// The mock screens load on demand, so the fixtures they draw from stay out of
// the bundle everyone downloads.
const mock = (file: () => Promise<Record<string, unknown>>, name: string) =>
  lazyRouteComponent(file as () => Promise<Record<string, never>>, name as never);

const mockIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock",
  component: mock(() => import("./mock/MockIndex"), "MockIndex"),
});
const mockShellRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/shell/$place",
  validateSearch: validateScene("shell"),
  component: mock(() => import("./mock/MockShell"), "MockShell"),
});
const mockPasskeysRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/passkeys",
  validateSearch: validateScene("passkeys"),
  component: mock(() => import("./mock/MockShell"), "MockPasskeys"),
});
const mockAuthenticatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/authenticator",
  validateSearch: validateScene("authenticator"),
  component: mock(() => import("./mock/MockShell"), "MockAuthenticator"),
});
const mockSignInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/sign-in",
  validateSearch: validateScene("signIn"),
  component: mock(() => import("./mock/MockSignIn"), "MockSignIn"),
});
const mockInvitationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/invitation",
  validateSearch: validateScene("invitation"),
  component: mock(() => import("./mock/MockSignIn"), "MockInvitation"),
});
const mockPasskeyPromptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/passkey-prompt",
  validateSearch: validateScene("passkeyPrompt"),
  component: mock(() => import("./mock/MockSignIn"), "MockPasskeyPrompt"),
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  mockIndexRoute,
  mockShellRoute,
  mockPasskeysRoute,
  mockAuthenticatorRoute,
  mockSignInRoute,
  mockInvitationRoute,
  mockPasskeyPromptRoute,
]);

/** Builds the router. Tests pass a memory history to start at a chosen address. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
