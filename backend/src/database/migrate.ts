import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { Pool } from 'pg';
import { readDatabaseConfig } from './database.config.js';

const MIGRATION_FILE_PATTERN = /^M?(\d{3,})_(.+)\.sql$/i;
const MIGRATION_LOCK_ID = 293_001;

export interface Migration {
  version: number;
  name: string;
  filename: string;
  sql: string;
  checksum: string;
}

export interface AppliedMigration {
  version: number;
  filename: string;
  checksum: string;
}

export interface MigrationResult {
  applied: Migration[];
  skipped: Migration[];
}

export function parseMigrationFilename(
  filename: string,
): { version: number; name: string } | null {
  const match = MIGRATION_FILE_PATTERN.exec(filename);

  if (!match) {
    return null;
  }

  return { version: Number(match[1]), name: match[2] };
}

export function checksumSql(sql: string): string {
  return createHash('sha256').update(sql, 'utf8').digest('hex');
}

export async function loadMigrations(migrationsDir: string): Promise<Migration[]> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const migrations: Migration[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }

    const parsed = parseMigrationFilename(entry.name);

    if (!parsed) {
      continue;
    }

    const sql = await readFile(resolve(migrationsDir, entry.name), 'utf8');
    migrations.push({
      ...parsed,
      filename: entry.name,
      sql,
      checksum: checksumSql(sql),
    });
  }

  migrations.sort((left, right) => left.version - right.version);

  const seenVersions = new Set<number>();

  for (const migration of migrations) {
    if (seenVersions.has(migration.version)) {
      throw new Error(`Duplicate migration version ${migration.version} in ${migrationsDir}.`);
    }

    seenVersions.add(migration.version);
  }

  return migrations;
}

const CREATE_MIGRATIONS_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version    integer PRIMARY KEY,
    filename   text NOT NULL,
    checksum   text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  );
`;

/**
 * Apply pending `M###_*.sql` migrations in version order.
 *
 * Each migration runs in its own transaction and is recorded in
 * `schema_migrations` with a SHA-256 checksum. Re-running is a no-op, while
 * editing an already-applied file fails fast instead of silently drifting.
 */
export async function runMigrations(
  pool: Pool,
  migrationsDir: string,
  log: (message: string) => void = console.log,
): Promise<MigrationResult> {
  const migrations = await loadMigrations(migrationsDir);
  const client = await pool.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);

    try {
      await client.query(CREATE_MIGRATIONS_TABLE);

      const { rows: appliedRows } = await client.query<AppliedMigration>(
        'SELECT version, filename, checksum FROM schema_migrations ORDER BY version',
      );
      const filesByVersion = new Map(migrations.map((migration) => [migration.version, migration]));

      for (const applied of appliedRows) {
        const file = filesByVersion.get(applied.version);

        if (!file) {
          throw new Error(
            `Migration ${applied.version} (${applied.filename}) is recorded as applied but missing from ${migrationsDir}.`,
          );
        }

        if (file.checksum !== applied.checksum) {
          throw new Error(
            `Migration ${file.filename} was modified after it was applied (checksum mismatch). Add a new migration instead.`,
          );
        }
      }

      const appliedVersions = new Set(appliedRows.map((migration) => migration.version));
      const applied: Migration[] = [];
      const skipped: Migration[] = [];

      for (const migration of migrations) {
        if (appliedVersions.has(migration.version)) {
          skipped.push(migration);
          log(`skip    ${migration.filename}`);
          continue;
        }

        log(`apply   ${migration.filename}`);
        await client.query('BEGIN');

        try {
          await client.query(migration.sql);
          await client.query(
            'INSERT INTO schema_migrations (version, filename, checksum) VALUES ($1, $2, $3)',
            [migration.version, migration.filename, migration.checksum],
          );
          await client.query('COMMIT');
          applied.push(migration);
        } catch (error) {
          await client.query('ROLLBACK');
          throw new Error(`Migration ${migration.filename} failed: ${(error as Error).message}`, {
            cause: error,
          });
        }
      }

      log(
        `${applied.length} applied, ${skipped.length} already applied (${migrations.length} versioned migrations found).`,
      );

      return { applied, skipped };
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
    }
  } finally {
    client.release();
  }
}

async function main(): Promise<void> {
  loadDotenv({ path: resolve(process.cwd(), '.env'), quiet: true });
  const migrationsDir = resolve(process.env.MIGRATIONS_DIR ?? resolve(process.cwd(), 'migrations'));
  const pool = new Pool(readDatabaseConfig());

  try {
    console.log(`Migrations directory: ${migrationsDir}`);
    await runMigrations(pool, migrationsDir);
  } finally {
    await pool.end();
  }
}

const entrypoint = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';

if (import.meta.url === entrypoint) {
  await main();
}
