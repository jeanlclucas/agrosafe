import { existsSync } from 'node:fs';
import { createDb } from '../src/lib/db';
import { createMovementExamples } from './examples';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');

const db = createDb(process.env.DATABASE_URL);
try {
  await createMovementExamples(db);
} finally {
  await db.$disconnect();
}
