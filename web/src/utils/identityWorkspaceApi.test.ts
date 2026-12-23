import assert from "node:assert/strict";
import test from "node:test";
import { fetchAllIdentityRecords } from "./identityWorkspaceApi.ts";

test("fetchAllIdentityRecords loads every server page in order", async () => {
  const originalFetch = globalThis.fetch;
  const requestedPages: number[] = [];
  globalThis.fetch = async (input, init) => {
    const page = Number(new URL(String(input), "http://localhost").searchParams.get("page"));
    requestedPages.push(page);
    assert.equal(new URL(String(input), "http://localhost").searchParams.get("limit"), "100");
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer token");
    return new Response(JSON.stringify({
      data: [{ id: page }],
      meta: { totalPages: 16 },
    }), { status: 200 });
  };

  try {
    const records = await fetchAllIdentityRecords<{ id: number }>("token");
    assert.deepEqual(records.map((record) => record.id), Array.from({ length: 16 }, (_, i) => i + 1));
    assert.deepEqual(requestedPages.sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i + 1));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
