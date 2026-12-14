import type { PoolConfig } from 'pg';

/** Default development database name; override with `PGDATABASE`. */
export const DEFAULT_DATABASE_NAME = 'khmer_name_matching';

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parsePort(value: string | undefined): number {
  const raw = optional(value) ?? '5432';
  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PGPORT must be an integer between 1 and 65535, received "${raw}".`);
  }

  return port;
}

function parseSslMode(value: string | undefined): PoolConfig['ssl'] {
  const mode = optional(value)?.toLowerCase();

  if (!mode || mode === 'disable' || mode === 'allow' || mode === 'prefer') {
    return undefined;
  }

  if (mode === 'require' || mode === 'verify-ca') {
    return { rejectUnauthorized: false };
  }

  if (mode === 'verify-full') {
    return { rejectUnauthorized: true };
  }

  throw new Error(`Unsupported PGSSLMODE "${value}". Use disable, require, verify-ca or verify-full.`);
}

/**
 * Build a node-postgres pool configuration from environment variables.
 *
 * `DATABASE_URL` takes precedence over the discrete `PG*` variables. Secrets
 * are never baked into source or documentation; they are supplied by the
 * environment (or a local, git-ignored `.env` file).
 */
export function readDatabaseConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const connectionString = optional(env.DATABASE_URL);
  const ssl = parseSslMode(env.PGSSLMODE);

  if (connectionString) {
    return { connectionString, ssl };
  }

  const config: PoolConfig = {
    host: optional(env.PGHOST) ?? 'localhost',
    port: parsePort(env.PGPORT),
    database: optional(env.PGDATABASE) ?? DEFAULT_DATABASE_NAME,
    ssl,
  };

  const user = optional(env.PGUSER);
  const password = optional(env.PGPASSWORD);

  if (user) {
    config.user = user;
  }

  if (password) {
    config.password = password;
  }

  return config;
}
