
import pg from 'pg';

import { env } from './env.js';

const { Pool } = pg;

export const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,

  // Local development uses a non-TLS connection.
  // Production requires TLS with certificate verification.
  ssl: env.DB_SSL
    ? {
        rejectUnauthorized: true,
      }
    : false,

  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (error) => {
  console.error(
    'Unexpected PostgreSQL pool error:',
    error.message,
  );
});

export async function verifyDatabase() {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_user AS user,
      NOW() AS server_time
  `);

  return result.rows[0];
}
