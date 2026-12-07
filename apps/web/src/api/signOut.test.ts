import { describe, expect, it, vi } from "vitest";

// T1.23 (issue #64): signing out ends only when the server has the request.
// The library's client is stood in for, so each of its answers can be given.
const librarySignOut = vi.fn();
vi.mock("better-auth/client", () => ({
  createAuthClient: () => ({ signOut: librarySignOut }),
}));

const { signOut } = await import("./auth");

describe("signing out (T1.23)", () => {
  it("is offline when the request never arrived", async () => {
    librarySignOut.mockRejectedValueOnce(new TypeError("Load failed"));
    expect(await signOut()).toBe("offline");
    librarySignOut.mockResolvedValueOnce({ data: null, error: { status: 0 } });
    expect(await signOut()).toBe("offline");
  });

  it("failed when the server did not end the session", async () => {
    librarySignOut.mockResolvedValueOnce({ data: null, error: { status: 503 } });
    expect(await signOut()).toBe("failed");
  });

  it("ended when the server ended it, or it had ended already", async () => {
    librarySignOut.mockResolvedValueOnce({ data: { success: true }, error: null });
    expect(await signOut()).toBe("ended");
    librarySignOut.mockResolvedValueOnce({ data: null, error: { status: 401 } });
    expect(await signOut()).toBe("ended");
  });
});
