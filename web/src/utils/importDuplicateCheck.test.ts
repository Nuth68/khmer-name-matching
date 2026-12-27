import assert from "node:assert/strict";
import test from "node:test";
import {
  createImportMergePlan,
  findImportDuplicateCases,
  type ImportDuplicateRecord,
} from "./importDuplicateCheck.ts";

function imported(rowNumber: number, latinName: string): ImportDuplicateRecord {
  return {
    id: `ROW-${rowNumber}`,
    kind: "import",
    rowNumber,
    externalRef: `STU-${rowNumber}`,
    khmerName: "",
    latinName,
    dateOfBirth: "",
    gender: "",
  };
}

test("findImportDuplicateCases checks each later import row and existing records", async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[][] = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { name: string; candidates: string[] };
    requests.push(body.candidates);
    const results = body.candidates.map((candidate) => {
      const score =
        body.name.includes("Dara") && candidate.includes("Dara") ? 90 : 25;
      return {
        candidate,
        spelling: score,
        variant: score,
        phonetic: score,
        score,
        matchedBy: "similarity",
        decision: score >= 80 ? "likely_match" : score >= 50 ? "review" : "no_match",
      };
    });
    return new Response(
      JSON.stringify({
        success: true,
        data: { name: "Sok Dara", results, bestMatch: results[0]?.candidate ?? null },
      }),
      { status: 200 },
    );
  };

  try {
    const existing: ImportDuplicateRecord = {
      ...imported(0, "Sokh Dara"),
      id: "DB-1",
      kind: "existing",
      rowNumber: undefined,
      externalRef: "SAVED-1",
    };
    const cases = await findImportDuplicateCases(
      [imported(2, "Sok Dara"), imported(3, "Sokh Dara"), imported(4, "Chan Thida")],
      [existing],
    );

    assert.deepEqual(
      cases.map(({ a, b }) => [a.id, b.id]),
      [
        ["ROW-2", "DB-1"],
        ["ROW-2", "ROW-3"],
        ["ROW-3", "DB-1"],
      ],
    );
    assert.ok(requests.every((candidates) => candidates.length <= 50));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("findImportDuplicateCases returns only high-potential matches", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { candidates: string[] };
    const results = body.candidates.map((candidate) => {
      const score = candidate.startsWith("Likely") ? 80 : 79;
      return {
        candidate,
        spelling: score,
        variant: score,
        phonetic: score,
        score,
        matchedBy: "similarity",
        decision: score >= 80 ? "likely_match" : "review",
      };
    });
    return new Response(
      JSON.stringify({
        success: true,
        data: { name: "Sok Dara", results, bestMatch: results[0]?.candidate ?? null },
      }),
      { status: 200 },
    );
  };

  try {
    const cases = await findImportDuplicateCases(
      [imported(2, "Sok Dara")],
      [
        { ...imported(0, "Likely candidate"), id: "DB-LIKELY", kind: "existing" },
        { ...imported(1, "Review candidate"), id: "DB-REVIEW", kind: "existing" },
      ],
    );

    assert.deepEqual(cases.map(({ b }) => b.id), ["DB-LIKELY"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("findImportDuplicateCases does not create review pairs from external-reference collisions alone", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { candidates: string[] };
    const results = body.candidates.map((candidate) => ({
      candidate,
      spelling: 40,
      variant: null,
      phonetic: 35,
      score: 40,
      matchedBy: "similarity",
      decision: "no_match",
    }));
    return new Response(
      JSON.stringify({
        success: true,
        data: { name: "Sok Dara", results, bestMatch: results[0]?.candidate ?? null },
      }),
      { status: 200 },
    );
  };

  try {
    const first = imported(2, "Sok Dara");
    const second = imported(3, "Unrelated Name");
    second.externalRef = first.externalRef;

    const cases = await findImportDuplicateCases([first, second]);

    assert.deepEqual(cases, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("findImportDuplicateCases retains API scores for each selectable Latin name", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ name: string; candidates: string[] }> = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { name: string; candidates: string[] };
    requests.push(body);
    const results = body.candidates.map((candidate) => {
      const score =
        candidate === "Panha" ? 70 : candidate === "Panga" ? 3 : 100;
      return {
        candidate,
        spelling: score,
        variant: null,
        phonetic: score,
        score,
        matchedBy: "similarity",
        decision: score >= 80 ? "likely_match" : score >= 50 ? "review" : "no_match",
      };
    });
    return new Response(
      JSON.stringify({
        success: true,
        data: { name: body.name, results, bestMatch: results[0]?.candidate ?? null },
      }),
      { status: 200 },
    );
  };

  try {
    const first = imported(2, "Panha");
    first.khmerName = "បញ្ញា";
    const second = imported(3, "Panga");
    second.khmerName = "បញ្ញា";
    const cases = await findImportDuplicateCases([first, second]);

    assert.equal(cases.length, 1);
    assert.equal(cases[0].nameScoreA, 70);
    assert.equal(cases[0].nameScoreB, 3);
    assert.ok(
      requests.some(
        ({ name, candidates }) =>
          name === "បញ្ញា" && candidates.includes("Panha") && candidates.includes("Panga"),
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("createImportMergePlan merges incoming rows into the saved record and skips them", () => {
  const row = imported(2, "Sok Dara");
  const saved: ImportDuplicateRecord = {
    ...row,
    id: "DB-1",
    kind: "existing",
    rowNumber: undefined,
    externalRef: "SAVED-1",
    latinName: "",
    dateOfBirth: "2000-01-01",
  };
  const candidate = {
    id: `${row.id}::${saved.id}`,
    a: row,
    b: saved,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.deepEqual(
    createImportMergePlan(
      [candidate],
      { [candidate.id]: "same" },
      { [candidate.id]: { name: "a", date_of_birth: "b" } },
    ),
    {
      skipRows: [2],
      rowOverrides: [],
      existingUpdates: [
        {
          identifier: "SAVED-1",
          values: { latin_name: "Sok Dara", date_of_birth: "2000-01-01" },
        },
      ],
    },
  );
});

test("createImportMergePlan applies selected values and fills nonconflicting blanks", () => {
  const earlier = imported(2, "Sok Dara");
  earlier.khmerName = "សុខ ដារ៉ា";
  const later = imported(3, "Sokh Dara");
  later.dateOfBirth = "2000-01-01";
  const candidate = {
    id: `${earlier.id}::${later.id}`,
    a: earlier,
    b: later,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.deepEqual(
    createImportMergePlan(
      [candidate],
      { [candidate.id]: "same" },
      { [candidate.id]: { name: "b" } },
    ),
    {
      skipRows: [3],
      rowOverrides: [
        {
          rowNumber: 2,
          values: {
            external_ref: "STU-2",
            khmer_name: "សុខ ដារ៉ា",
            latin_name: "Sokh Dara",
            date_of_birth: "2000-01-01",
          },
        },
      ],
      existingUpdates: [],
    },
  );
});

test("createImportMergePlan keeps a later external reference when the retained row has none", () => {
  const earlier = imported(2, "Sok Dara");
  earlier.externalRef = "";
  const later = imported(3, "Sokh Dara");
  later.externalRef = "STU-3";
  const candidate = {
    id: `${earlier.id}::${later.id}`,
    a: earlier,
    b: later,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.deepEqual(
    createImportMergePlan(
      [candidate],
      { [candidate.id]: "same" },
      { [candidate.id]: { name: "a" } },
    ),
    {
      skipRows: [3],
      rowOverrides: [
        {
          rowNumber: 2,
          values: { latin_name: "Sok Dara", external_ref: "STU-3" },
        },
      ],
      existingUpdates: [],
    },
  );
});

test("createImportMergePlan requires a choice for conflicting nonempty values", () => {
  const first = imported(2, "Sok Dara");
  const second = imported(3, "Sokh Dara");
  const candidate = {
    id: `${first.id}::${second.id}`,
    a: first,
    b: second,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.throws(
    () => createImportMergePlan([candidate], { [candidate.id]: "same" }),
    /Choose which value to keep for name/,
  );
});

test("createImportMergePlan rejects contradictory choices across a merged group", () => {
  const first = imported(2, "Sok Dara");
  const second = imported(3, "Sokh Dara");
  const third = imported(4, "Sok Dara Vann");
  const firstPair = {
    id: `${first.id}::${second.id}`,
    a: first,
    b: second,
    score: 90,
    decision: "likely_match" as const,
  };
  const secondPair = {
    id: `${second.id}::${third.id}`,
    a: second,
    b: third,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.throws(
    () =>
      createImportMergePlan(
        [firstPair, secondPair],
        { [firstPair.id]: "same", [secondPair.id]: "same" },
        {
          [firstPair.id]: { name: "a" },
          [secondPair.id]: { name: "b" },
        },
      ),
    /different selected name values/,
  );
});

test("createImportMergePlan blocks a merged target whose external reference already exists", () => {
  const first = imported(2, "Sok Dara");
  first.externalRef = "SAVED-1";
  const second = imported(3, "Sok Dara");
  const candidate = {
    id: `${first.id}::${second.id}`,
    a: first,
    b: second,
    score: 90,
    decision: "likely_match" as const,
  };

  assert.throws(
    () =>
      createImportMergePlan(
        [candidate],
        { [candidate.id]: "same" },
        {},
        new Set(["SAVED-1"]),
      ),
    /CSV row 2 cannot be merged because its external reference already exists/,
  );
});
