import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checksumSql, loadMigrations, parseMigrationFilename } from './migrate.js';

describe('parseMigrationFilename', () => {
  it('parses the T293 migration names', () => {
    expect(parseMigrationFilename('M001_core_identity.sql')).toEqual({
      version: 1,
      name: 'core_identity',
    });
    expect(parseMigrationFilename('003_review_workflow.sql')).toEqual({
      version: 3,
      name: 'review_workflow',
    });
  });

  it('ignores names that are not versioned migrations', () => {
    expect(parseMigrationFilename('README.md')).toBeNull();
    expect(parseMigrationFilename('core_identity.sql')).toBeNull();
    expect(parseMigrationFilename('M001_core_identity.sql.bak')).toBeNull();
  });
});

describe('checksumSql', () => {
  it('is stable for the same content and changes with edits', () => {
    const original = checksumSql('CREATE TABLE demo (id int);');
    const same = checksumSql('CREATE TABLE demo (id int);');
    const edited = checksumSql('CREATE TABLE demo (id bigint);');

    expect(original).toBe(same);
    expect(edited).not.toBe(original);
    expect(original).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('loadMigrations', () => {
  let migrationsDir: string;

  beforeEach(async () => {
    migrationsDir = await mkdtemp(join(tmpdir(), 'khmer-migrations-'));
  });

  afterEach(async () => {
    await rm(migrationsDir, { recursive: true, force: true });
  });

  it('loads only versioned SQL files in version order', async () => {
    await writeFile(join(migrationsDir, 'M002_second.sql'), 'SELECT 2;\n');
    await writeFile(join(migrationsDir, 'M001_first.sql'), 'SELECT 1;\n');
    await writeFile(join(migrationsDir, 'notes.md'), 'not a migration\n');

    const migrations = await loadMigrations(migrationsDir);

    expect(migrations.map((migration) => migration.version)).toEqual([1, 2]);
    expect(migrations.map((migration) => migration.filename)).toEqual([
      'M001_first.sql',
      'M002_second.sql',
    ]);
    expect(migrations[0].checksum).toBe(checksumSql('SELECT 1;\n'));
  });

  it('rejects duplicate versions', async () => {
    await writeFile(join(migrationsDir, 'M001_first.sql'), 'SELECT 1;\n');
    await writeFile(join(migrationsDir, '001_duplicate.sql'), 'SELECT 2;\n');

    await expect(loadMigrations(migrationsDir)).rejects.toThrow(/Duplicate migration version 1/);
  });
});
