import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL?.trim();
const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;

let dbCredentials;
if (databaseUrl) {
  dbCredentials = { url: databaseUrl };
} else {
  if (!sqlHost) {
    throw new Error('Set DATABASE_URL or SQL_HOST in environment variables.');
  }
  if (!sqlDbName) {
    throw new Error('SQL_DB_NAME must be set in environment variables.');
  }
  if (!user) {
    throw new Error('SQL_ADMIN_USER must be set in environment variables.');
  }
  if (!password) {
    throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
  }

  const portValue = process.env.SQL_PORT;
  const port = portValue ? Number(portValue) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SQL_PORT must be an integer between 1 and 65535.');
  }

  dbCredentials = {
    host: sqlHost,
    port,
    user,
    password,
    database: sqlDbName,
    ssl: false,
  };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
