import assert from "node:assert/strict";
import test from "node:test";
import { checkDuplicateNames } from "./duplicateCheckApi.ts";

test("checkDuplicateNames calls the NestJS route and returns validated candidate evidence", async () => {
  const originalFetch = globalThis.fetch;
  const result = {
    name: "សុខ ដារ៉ា",
    results: [
      {
        candidate: "Sokh Dara",
        spelling: 89,
        variant: 100,
        phonetic: 100,
        score: 100,
        matchedBy: "variant",
        decision: "likely_match",
      },
    ],
    bestMatch: "Sokh Dara",
  };
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ success: true, data: result }), { status: 200 });
  };

  try {
    assert.deepEqual(await checkDuplicateNames("សុខ ដារ៉ា", ["Sokh Dara"]), result);
    assert.equal(requestUrl, "/api/v1/names/duplicates/check");
    assert.equal(requestInit?.method, "POST");
    assert.equal(requestInit?.body, JSON.stringify({ name: "សុខ ដារ៉ា", candidates: ["Sokh Dara"] }));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("checkDuplicateNames rejects an unexpected response shape", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ success: true, data: { results: [] } }), { status: 200 });

  try {
    await assert.rejects(checkDuplicateNames("សុខ ដារ៉ា", ["Sokh Dara"]), /unexpected format/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
