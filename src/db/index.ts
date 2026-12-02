import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const requiredSqlEnv = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in environment variables.`);
  }
  return value;
};

const createSqlConnectionOptions = () => {
  const portValue = process.env.SQL_PORT;
  const port = portValue ? Number(portValue) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SQL_PORT must be an integer between 1 and 65535.');
  }
  return {
    host: requiredSqlEnv('SQL_HOST'),
    user: requiredSqlEnv('SQL_USER'),
    password: process.env.SQL_PASSWORD,
    database: requiredSqlEnv('SQL_DB_NAME'),
    port,
  };
};

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const connectionOptions = databaseUrl
      ? { connectionString: databaseUrl }
      : createSqlConnectionOptions();

    global._postgresPool = new Pool({
      ...connectionOptions,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
