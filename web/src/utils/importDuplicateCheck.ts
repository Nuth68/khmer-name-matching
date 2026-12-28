import { checkDuplicateNames } from "./duplicateCheckApi.ts";

export type ImportDuplicateRecord = {
  id: string;
  kind: "import" | "existing";
  rowNumber?: number;
  externalRef: string;
  khmerName: string;
  latinName: string;
  dateOfBirth: string;
  gender: string;
};

export type ImportDuplicateCase = {
  id: string;
  a: ImportDuplicateRecord;
  b: ImportDuplicateRecord;
  score: number;
  nameScoreA?: number;
  nameScoreB?: number;
  decision: "review" | "likely_match";
};

export type ImportMergePlan = {
  skipRows: number[];
  rowOverrides: Array<{ rowNumber: number; values: Record<string, string> }>;
  existingUpdates: Array<{ identifier: string; values: Record<string, string> }>;
};

export type DuplicateDecisions = Record<string, "same" | "different">;
export type ImportFieldChoice = "a" | "b";
export type ImportChoiceField = "name" | "date_of_birth" | "gender";
export type ImportFieldChoices = Partial<Record<ImportChoiceField, ImportFieldChoice>>;
export type DuplicateFieldChoices = Record<string, ImportFieldChoices>;

const CANDIDATE_BATCH_SIZE = 50;
const SCAN_CONCURRENCY = 8;
const MERGE_FIELDS = ["khmer_name", "latin_name", "date_of_birth", "gender"] as const;

function primaryName(record: ImportDuplicateRecord): string {
  return record.khmerName || record.latinName;
}

function selectedName(record: ImportDuplicateRecord): string {
  return record.latinName || primaryName(record);
}

function normalizeGender(value: string): string {
  const normalized = value.trim().toLocaleLowerCase();
  if (normalized === "m") return "male";
  if (normalized === "f") return "female";
  return normalized;
}

function needsImportChoice(candidate: ImportDuplicateCase, field: ImportChoiceField): boolean {
  const first =
    field === "name"
      ? primaryName(candidate.a)
      : field === "date_of_birth"
        ? candidate.a.dateOfBirth
        : normalizeGender(candidate.a.gender);
  const second =
    field === "name"
      ? primaryName(candidate.b)
      : field === "date_of_birth"
        ? candidate.b.dateOfBirth
        : normalizeGender(candidate.b.gender);
  return Boolean(first && second && first.trim().toLocaleLowerCase() !== second.trim().toLocaleLowerCase());
}

function mergeFieldValue(
  record: ImportDuplicateRecord,
  field: (typeof MERGE_FIELDS)[number],
): string {
  switch (field) {
    case "khmer_name":
      return record.khmerName;
    case "latin_name":
      return record.latinName;
    case "date_of_birth":
      return record.dateOfBirth;
    case "gender":
      return normalizeGender(record.gender);
  }
}

function pairId(a: ImportDuplicateRecord, b: ImportDuplicateRecord): string {
  return `${a.id}::${b.id}`;
}

function addCase(
  cases: Map<string, ImportDuplicateCase>,
  a: ImportDuplicateRecord,
  b: ImportDuplicateRecord,
  score: number,
  decision: "review" | "likely_match",
  nameScores?: { a?: number; b?: number },
): void {
  if (a.id === b.id) return;
  const id = pairId(a, b);
  const current = cases.get(id);
  const replaceMatch = !current || score > current.score;
  cases.set(id, {
    id,
    a,
    b,
    score: replaceMatch ? score : current.score,
    decision: replaceMatch ? decision : current.decision,
    nameScoreA: nameScores?.a ?? current?.nameScoreA,
    nameScoreB: nameScores?.b ?? current?.nameScoreB,
  });
}

async function scoreSelectedNames(
  source: ImportDuplicateRecord,
  candidates: ImportDuplicateRecord[],
  signal?: AbortSignal,
): Promise<Map<string, number>> {
  const namedRecords = [source, ...candidates].filter((record) => selectedName(record));
  const scores = new Map<string, number>();
  const indicesByName = new Map<string, ImportDuplicateRecord[]>();

  for (let start = 0; start < namedRecords.length; start += CANDIDATE_BATCH_SIZE) {
    const batch = namedRecords.slice(start, start + CANDIDATE_BATCH_SIZE);
    batch.forEach((record) => {
      const name = selectedName(record);
      const records = indicesByName.get(name) ?? [];
      records.push(record);
      indicesByName.set(name, records);
    });

    const result = await checkDuplicateNames(
      primaryName(source),
      batch.map(selectedName),
      signal,
    );
    result.results.forEach((match) => {
      const record = indicesByName.get(match.candidate)?.shift();
      if (record && match.score !== null) scores.set(record.id, match.score);
    });
  }

  return scores;
}

async function compareCandidates(
  source: ImportDuplicateRecord,
  candidates: ImportDuplicateRecord[],
  cases: Map<string, ImportDuplicateCase>,
  signal?: AbortSignal,
): Promise<void> {
  const sourceName = primaryName(source);
  if (!sourceName) return;

  for (let start = 0; start < candidates.length; start += CANDIDATE_BATCH_SIZE) {
    const batch = candidates.slice(start, start + CANDIDATE_BATCH_SIZE);
    const namedCandidates = batch.filter((candidate) => primaryName(candidate));
    if (namedCandidates.length === 0) continue;

    const result = await checkDuplicateNames(
      sourceName,
      namedCandidates.map(primaryName),
      signal,
    );
    const selectedNameScores = await scoreSelectedNames(source, batch, signal);
    const indicesByName = new Map<string, number[]>();
    namedCandidates.forEach((candidate, index) => {
      const indices = indicesByName.get(primaryName(candidate)) ?? [];
      indices.push(index);
      indicesByName.set(primaryName(candidate), indices);
    });

    result.results.forEach((match) => {
      const index = indicesByName.get(match.candidate)?.shift();
      const candidate = index === undefined ? undefined : namedCandidates[index];
      if (!candidate || match.score === null || match.score < 50) return;
      addCase(
        cases,
        source,
        candidate,
        match.score,
        match.decision === "likely_match" ? "likely_match" : "review",
        {
          a: selectedNameScores.get(source.id),
          b: selectedNameScores.get(candidate.id),
        },
      );
    });
  }
}

export async function findImportDuplicateCases(
  importedRecords: ImportDuplicateRecord[],
  existingRecords: ImportDuplicateRecord[] = [],
  signal?: AbortSignal,
): Promise<ImportDuplicateCase[]> {
  const cases = new Map<string, ImportDuplicateCase>();

  for (let start = 0; start < importedRecords.length; start += SCAN_CONCURRENCY) {
    await Promise.all(
      importedRecords.slice(start, start + SCAN_CONCURRENCY).map(async (source, offset) => {
        const laterImported = importedRecords.slice(start + offset + 1);
        const candidates = [...laterImported, ...existingRecords];
        await compareCandidates(source, candidates, cases, signal);
      }),
    );
  }

  return Array.from(cases.values())
    .filter((candidate) => candidate.decision === "likely_match")
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function createImportMergePlan(
  duplicateCases: ImportDuplicateCase[],
  decisions: DuplicateDecisions,
  fieldChoices: DuplicateFieldChoices = {},
  existingExternalRefs: ReadonlySet<string> = new Set(),
): ImportMergePlan {
  const records = new Map<string, ImportDuplicateRecord>();
  duplicateCases.forEach(({ a, b }) => {
    records.set(a.id, a);
    records.set(b.id, b);
  });

  const parent = new Map(Array.from(records.keys(), (id) => [id, id]));
  const find = (id: string): string => {
    const root = parent.get(id);
    if (!root) throw new Error(`Duplicate record ${id} is missing.`);
    if (root === id) return id;
    const resolved = find(root);
    parent.set(id, resolved);
    return resolved;
  };
  const union = (a: string, b: string) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent.set(rootB, rootA);
  };

  for (const candidate of duplicateCases) {
    if (!decisions[candidate.id]) {
      throw new Error("Review every possible duplicate before importing.");
    }
    if (decisions[candidate.id] === "same") {
      for (const field of ["name", "date_of_birth", "gender"] as const) {
        if (needsImportChoice(candidate, field) && !fieldChoices[candidate.id]?.[field]) {
          throw new Error(`Choose which value to keep for ${field.replace(/_/g, " ")}.`);
        }
      }
      union(candidate.a.id, candidate.b.id);
    }
  }

  for (const candidate of duplicateCases) {
    if (
      decisions[candidate.id] === "different" &&
      find(candidate.a.id) === find(candidate.b.id)
    ) {
      throw new Error("Review decisions conflict: a pair marked different is included in a merge.");
    }
  }

  const groups = new Map<string, ImportDuplicateRecord[]>();
  records.forEach((record) => {
    const root = find(record.id);
    const group = groups.get(root) ?? [];
    group.push(record);
    groups.set(root, group);
  });

  const plan: ImportMergePlan = { skipRows: [], rowOverrides: [], existingUpdates: [] };
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const existing = group.filter((record) => record.kind === "existing");
    if (existing.length > 1) {
      const existingLabels = existing
        .map((record) => record.latinName || record.khmerName || record.externalRef || record.id)
        .join(" and ");
      throw new Error(
        `An import can merge incoming rows into one saved record, not merge saved records together (${existingLabels}). Mark one of those matches as "Not the same person".`,
      );
    }

    const imported = group
      .filter((record) => record.kind === "import")
      .sort((a, b) => (a.rowNumber ?? 0) - (b.rowNumber ?? 0));
    const target = existing[0] ?? imported[0];
    if (!target) continue;
    if (
      target.kind === "import" &&
      target.externalRef &&
      existingExternalRefs.has(target.externalRef)
    ) {
      throw new Error(
        `CSV row ${target.rowNumber} cannot be merged because its external reference already exists. Correct the reference or mark the matching rows as different.`,
      );
    }

    const mergeSources = [
      target,
      ...group
        .filter((record) => record.id !== target.id)
        .sort((a, b) => (a.rowNumber ?? 0) - (b.rowNumber ?? 0)),
    ];
    const values: Record<string, string> = {};
    for (const field of MERGE_FIELDS) {
      const choiceField: ImportChoiceField =
        field === "khmer_name" || field === "latin_name"
          ? "name"
          : field;
      const chosenValues = duplicateCases
        .filter(
          (candidate) =>
            decisions[candidate.id] === "same" &&
            find(candidate.a.id) === find(target.id) &&
            fieldChoices[candidate.id]?.[choiceField],
        )
        .map((candidate) => {
          const chosenRecord =
            fieldChoices[candidate.id]?.[choiceField] === "a" ? candidate.a : candidate.b;
          return mergeFieldValue(chosenRecord, field);
        })
        .filter(Boolean);
      const distinctChosenValues = [...new Set(chosenValues)];
      if (distinctChosenValues.length > 1) {
        throw new Error(
          `Review decisions conflict: the merged records have different selected ${choiceField.replace(/_/g, " ")} values.`,
        );
      }
      const value =
        distinctChosenValues[0] ||
        mergeFieldValue(target, field) ||
        mergeSources.map((record) => mergeFieldValue(record, field)).find(Boolean) ||
        "";
      if (value) values[field] = value;
    }

    if (target.kind === "existing") {
      plan.existingUpdates.push({ identifier: target.externalRef || target.id, values });
      plan.skipRows.push(...imported.map((record) => record.rowNumber!));
    } else {
      const externalRef =
        target.externalRef ||
        mergeSources
          .map((record) => record.externalRef)
          .find((reference) => reference && !existingExternalRefs.has(reference));
      if (externalRef) values.external_ref = externalRef;
      plan.rowOverrides.push({ rowNumber: target.rowNumber!, values });
      plan.skipRows.push(
        ...imported
          .filter((record) => record.id !== target.id)
          .map((record) => record.rowNumber!),
      );
    }
  }

  plan.skipRows = [...new Set(plan.skipRows)].sort((a, b) => a - b);
  return plan;
}
