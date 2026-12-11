import { DEFAULT_DATABASE_NAME, readDatabaseConfig } from './database.config.js';

describe('readDatabaseConfig', () => {
  it('prefers DATABASE_URL over the discrete PG* variables', () => {
    const config = readDatabaseConfig({
      DATABASE_URL: 'postgres://app@db.example.test:5432/identity',
      PGHOST: 'ignored',
      PGDATABASE: 'ignored',
    });

    expect(config).toEqual({
      connectionString: 'postgres://app@db.example.test:5432/identity',
      ssl: undefined,
    });
  });

  it('reads discrete variables and falls back to documented defaults', () => {
    const config = readDatabaseConfig({
      PGHOST: '127.0.0.1',
      PGPORT: '55432',
      PGUSER: 'local_operator',
      PGPASSWORD: 'local-only-password',
      PGDATABASE: 'khmer_name_matching_test',
    });

    expect(config).toEqual({
      host: '127.0.0.1',
      port: 55432,
      database: 'khmer_name_matching_test',
      user: 'local_operator',
      password: 'local-only-password',
      ssl: undefined,
    });
  });

  it('uses the default database name and omits unset credentials', () => {
    const config = readDatabaseConfig({});

    expect(config).toEqual({
      host: 'localhost',
      port: 5432,
      database: DEFAULT_DATABASE_NAME,
      ssl: undefined,
    });
    expect(config).not.toHaveProperty('user');
    expect(config).not.toHaveProperty('password');
  });

  it('treats blank values as unset', () => {
    const config = readDatabaseConfig({
      DATABASE_URL: '   ',
      PGHOST: '',
      PGDATABASE: '',
    });

    expect(config.host).toBe('localhost');
    expect(config.database).toBe(DEFAULT_DATABASE_NAME);
  });

  it('maps supported PGSSLMODE values', () => {
    expect(readDatabaseConfig({ PGSSLMODE: 'require' }).ssl).toEqual({
      rejectUnauthorized: false,
    });
    expect(readDatabaseConfig({ PGSSLMODE: 'verify-full' }).ssl).toEqual({
      rejectUnauthorized: true,
    });
    expect(readDatabaseConfig({ PGSSLMODE: 'disable' }).ssl).toBeUndefined();
  });

  it('rejects an invalid port', () => {
    expect(() => readDatabaseConfig({ PGPORT: 'not-a-port' })).toThrow(/PGPORT/);
  });

  it('rejects an unsupported ssl mode', () => {
    expect(() => readDatabaseConfig({ PGSSLMODE: 'sometimes' })).toThrow(/PGSSLMODE/);
  });
});
