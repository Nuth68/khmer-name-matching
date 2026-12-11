#!/usr/bin/env node
//
// Verify that the NestJS DatabaseModule can use the shared PG_POOL against the
// migrated identity schema. Run after `npm run db:migrate` (or the acceptance
// script, which builds first). Exits non-zero if the expected schema is absent.

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { PG_POOL } from '../dist/database/database.module.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
const pool = app.get(PG_POOL);

try {
  const { rows: databaseRows } = await pool.query(
    'SELECT current_database() AS database',
  );
  const { rows: tableRows } = await pool.query(`
    SELECT count(*)::int AS tables
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `);
  const { rows: migrationRows } = await pool.query(
    'SELECT count(*)::int AS migrations FROM schema_migrations',
  );
  const { rows: decisionRows } = await pool.query(
    'SELECT count(*)::int AS decisions FROM identity_review_decisions',
  );

  const database = databaseRows[0]?.database;
  const tables = tableRows[0]?.tables;
  const migrations = migrationRows[0]?.migrations;
  const decisions = decisionRows[0]?.decisions;

  if (tables !== 8) {
    throw new Error(`Expected 8 public tables, found ${tables}.`);
  }

  if (migrations !== 3) {
    throw new Error(`Expected 3 applied migrations, found ${migrations}.`);
  }

  if (decisions !== 1) {
    throw new Error(`Expected 1 seeded review decision, found ${decisions}.`);
  }

  console.log(
    `PASS  PG_POOL connected to ${database}: ${tables} tables, ` +
      `${migrations} migrations, ${decisions} review decision`,
  );
} finally {
  await pool.end();
  await app.close();
}
