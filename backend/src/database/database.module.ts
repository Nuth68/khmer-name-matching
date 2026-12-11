import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { readDatabaseConfig } from './database.config.js';

export const PG_POOL = 'PG_POOL';

/**
 * Shared PostgreSQL pool for the identity-records schema.
 *
 * The pool is created lazily by node-postgres; importing the module does not
 * open a connection. Set the connection variables documented in
 * `docs/database/postgresql-setup.md` before the first query.
 */
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: () => new Pool(readDatabaseConfig()),
    },
  ],
  exports: [PG_POOL],
})
export class DatabaseModule {}
