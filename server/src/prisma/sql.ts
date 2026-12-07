import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) {
  throw new Error('DATABASE_URL is required to start WaitWise.');
}

/** Dedicated PostgreSQL pool for transaction-safe appointment token operations. */
export const sqlPool = new Pool({
  connectionString,
  max: Number(process.env['PG_POOL_MAX'] ?? 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  // Render/managed PostgreSQL URLs commonly specify sslmode=require.
  ssl: /sslmode=require/i.test(connectionString)
    ? { rejectUnauthorized: false }
    : undefined,
});

sqlPool.on('error', (error) => {
  console.error('[WaitWise PostgreSQL pool] Unexpected idle-client error:', error);
});
