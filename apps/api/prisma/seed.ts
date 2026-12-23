import { existsSync } from 'node:fs';
import { hashPassword } from '../src/lib/auth';
import { createDb } from '../src/lib/db';
import { createBaseExamples } from './examples';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const { DATABASE_URL, SEED_PASSWORD } = process.env;
if (!DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');
if (!SEED_PASSWORD || SEED_PASSWORD.length < 10) {
  throw new Error('Defina SEED_PASSWORD no .env, com ao menos 10 caracteres');
}

const db = createDb(DATABASE_URL);

try {
  if ((await db.user.count()) > 0) {
    console.log('O banco já tem usuários. Nada foi alterado.');
  } else {
    await createBaseExamples(db, await hashPassword(SEED_PASSWORD));
    console.log('Dados de exemplo criados. Contas: admin@, gestor@ e portaria@agrosafe.example');
  }
} finally {
  await db.$disconnect();
}
