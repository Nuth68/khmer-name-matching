import pg from 'pg';
import { hashPassword } from '../dist/auth/auth.crypto.js';
import { readDatabaseConfig } from '../dist/database/database.config.js';

const email = process.env.DEMO_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.DEMO_ADMIN_PASSWORD;

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 16) {
  throw new Error('Set DEMO_ADMIN_EMAIL and a unique DEMO_ADMIN_PASSWORD of at least 16 characters.');
}

const pool = new pg.Pool(readDatabaseConfig());
try {
  const result = await pool.query(
    `INSERT INTO app_users (organization_id, display_name, email, password_hash, role)
     SELECT id, 'Demo Administrator', $1, $2, 'SUPERADMIN'
     FROM organizations WHERE code = 'DEMO-SCH'
     ON CONFLICT (lower(email)) WHERE email IS NOT NULL DO NOTHING`,
    [email, hashPassword(password)],
  );
  if (result.rowCount !== 1) {
    throw new Error('Demo admin was not created. Seed the demo organization and use an unused email.');
  }
  console.log('Created the demo administrator.');
} finally {
  await pool.end();
}
