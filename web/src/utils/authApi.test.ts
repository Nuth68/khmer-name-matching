import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthApiError,
  fetchCurrentUser,
  loginAccount,
  logoutSession,
  mapBackendRoleToSidebarRole,
  refreshSession,
} from "./authApi.ts";

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("mapBackendRoleToSidebarRole maps SUPERADMIN, ADMIN, REVIEWER, and VIEWER", () => {
  assert.equal(mapBackendRoleToSidebarRole("SUPERADMIN"), "admin");
  assert.equal(mapBackendRoleToSidebarRole("ADMIN"), "admin");
  assert.equal(mapBackendRoleToSidebarRole("REVIEWER"), "analyst");
  assert.equal(mapBackendRoleToSidebarRole("VIEWER"), "reviewer");
});

test("loginAccount handles 200 success and 401/403 AuthApiError", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    mockJsonResponse(200, {
      success: true,
      data: {
        accessToken: "jwt-token",
        expiresIn: 900,
        user: {
          id: "u1",
          fullName: "Super Admin",
          email: "super@test.local",
          role: "SUPERADMIN",
          status: "ACTIVE",
          createdAt: "2026-12-16T00:00:00Z",
        },
      },
    });
  try {
    const res = await loginAccount({ email: "super@test.local", password: "StrongPassword123!" });
    assert.equal(res.accessToken, "jwt-token");
    assert.equal(res.user.role, "SUPERADMIN");

    globalThis.fetch = async () =>
      mockJsonResponse(403, { success: false, error: { code: "FORBIDDEN", message: "Your account has been suspended." } });
    await assert.rejects(
      () => loginAccount({ email: "susp@test.local", password: "StrongPassword123!" }),
      (err: unknown) => err instanceof AuthApiError && err.status === 403 && err.message.includes("suspended"),
    );

    globalThis.fetch = async () => mockJsonResponse(401, { error: "Invalid email or password." });
    await assert.rejects(
      () => loginAccount({ email: "bad@test.local", password: "wrong" }),
      (err: unknown) => err instanceof AuthApiError && err.status === 401,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("refreshSession, fetchCurrentUser, and logoutSession call expected endpoints", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith("/refresh") || url.endsWith("/me")) {
      const user = {
        id: "u1",
        fullName: "Admin User",
        email: "admin@test.local",
        role: "ADMIN",
        status: "ACTIVE",
        createdAt: "2026-12-16T00:00:00Z",
      };
      return mockJsonResponse(
        200,
        url.endsWith("/refresh")
          ? { success: true, data: { accessToken: "refreshed-jwt", expiresIn: 900, user } }
          : { success: true, data: user },
      );
    }
    return mockJsonResponse(200, { success: true, data: { message: "Logged out" } });
  };

  try {
    const refreshed = await refreshSession("csrf-123");
    assert.equal(refreshed.accessToken, "refreshed-jwt");
    const me = await fetchCurrentUser("refreshed-jwt");
    assert.equal(me.role, "ADMIN");
    await logoutSession("csrf-123");
    assert.deepEqual(calls, ["/api/v1/auth/refresh", "/api/v1/auth/me", "/api/v1/auth/logout"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
