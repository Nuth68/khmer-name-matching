import { NAME_FIELDS, type ImportField, type SheetRow } from './import-columns.js';

const LETTER = /\p{L}/u;
const DISALLOWED = /[<>\p{Cc}]/u;

type Script = 'khmer' | 'latin' | 'mixed' | 'unknown';
type Name = { original: string; normalized: string; script: Script; alternative: boolean; given?: string; family?: string };

function scriptOf(value: string): Script {
  const letters = [...value].filter((char) => LETTER.test(char));
  const khmer = letters.some((char) => /\p{Script=Khmer}/u.test(char));
  const latin = letters.some((char) => /\p{Script=Latin}/u.test(char));
  if (khmer && latin) return 'mixed';
  if (letters.length && letters.every((char) => /\p{Script=Khmer}/u.test(char))) return 'khmer';
  if (letters.length && letters.every((char) => /\p{Script=Latin}/u.test(char))) return 'latin';
  return 'unknown';
}

function splitScripts(value: string): string[] {
  if (scriptOf(value) !== 'mixed') return [value];
  const parts = value.split(/[|/;()（）]|\s+[-–—]\s+/u).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => ['khmer', 'latin'].includes(scriptOf(part)))
    && new Set(parts.map(scriptOf)).size === 2) return parts;
  // Separate script blocks at explicit spaces. For interleaved words, keep
  // their relative order within each script and retain the source as an alias.
  const spans = [...value.matchAll(/\S+/gu)];
  const scripts = spans.map(([word]) => scriptOf(word));
  if (!scripts.every((script) => script === 'khmer' || script === 'latin')) return [value];
  const boundary = scripts.findIndex((script) => script !== scripts[0]);
  if (boundary > 0 && scripts.slice(boundary).every((script) => script === scripts[boundary])) {
    const offset = spans[boundary].index;
    return [value.slice(0, offset).trimEnd(), value.slice(offset)];
  }
  if (boundary > 0) {
    return [scripts[0], scripts[boundary]].map((script) =>
      spans.filter((_, index) => scripts[index] === script).map(([word]) => word).join(' '),
    );
  }
  return [value];
}

export function projectMappedRow(row: SheetRow, fields: ImportField[]) {
  const values: Record<string, string> = {};
  const names: Name[] = [];
  const components: Array<{ part: 'first_name' | 'last_name'; value: string }> = [];
  let error: string | undefined;

  const add = (original: string, alternative: boolean, given?: string, family?: string) => {
    const normalized = original.normalize('NFC').replace(/\s+/gu, ' ').toLowerCase();
    if ([...original].length > 150 || [...normalized].length > 150 || !LETTER.test(original)
      || DISALLOWED.test(original)) {
      error = 'Mapped names must have 1–150 characters, include a letter, and contain no markup or control characters.';
      return;
    }
    names.push({ original, normalized, script: scriptOf(original), alternative, given, family });
  };

  fields.forEach((field, index) => {
    const value = row.cells[index]?.trim();
    if (!value || field === 'ignore') return;
    if (!NAME_FIELDS.has(field)) {
      values[field] = value;
    } else if (field === 'first_name' || field === 'last_name') {
      components.push({ part: field, value });
    } else {
      const parts = splitScripts(value);
      for (const part of parts) add(part, field === 'alternative_name');
      if (parts.length > 1 && [...value].length <= 150) add(value, true);
    }
  });

  if (components.length) {
    const byScript = new Map<Script, typeof components>();
    for (const component of components) {
      for (const part of splitScripts(component.value)) {
        const script = scriptOf(part);
        const group = byScript.get(script) ?? [];
        group.push({ ...component, value: part });
        byScript.set(script, group);
      }
    }
    for (const group of byScript.values()) {
      const given = group.filter(({ part }) => part === 'first_name').map(({ value }) => value).join(' ');
      const family = group.filter(({ part }) => part === 'last_name').map(({ value }) => value).join(' ');
      const full = group.map(({ value }) => value).join(' ');
      const existing = names.find((name) => !name.alternative && name.original === full);
      if (existing) {
        existing.given = given || undefined;
        existing.family = family || undefined;
      } else {
        add(full, false, given || undefined, family || undefined);
      }
    }
  }

  const primary = names.find((name) => !name.alternative && name.script === 'khmer')
    ?? names.find((name) => !name.alternative) ?? names[0];
  if (primary) values.name = primary.original; // Reuse metadata and name validation.
  const remaining = primary ? [primary, ...names.filter((name) => name !== primary)] : names;
  const distinct = new Set<string>();
  const mappedNames = remaining.filter((name) => {
    const key = JSON.stringify([name.script, name.normalized]);
    if (distinct.has(key)) return false;
    distinct.add(key);
    return true;
  });
  return { rowNumber: row.rowNumber, values, mappedNames, error };
}
