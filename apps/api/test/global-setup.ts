import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';
import { createDb } from '../src/lib/db';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

const TEST_DATABASE = 'agrosafe_test';

/** Recria um banco só para os testes, no mesmo servidor do .env. O banco de uso não é tocado. */
export default async function setup(project: TestProject): Promise<void> {
  const envFile = new URL('../../../.env', import.meta.url);
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');

  const server = createDb(process.env.DATABASE_URL);
  try {
    await server.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
    await server.$executeRawUnsafe(`CREATE DATABASE ${TEST_DATABASE}`);
  } finally {
    await server.$disconnect();
  }

  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${TEST_DATABASE}`;
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
  project.provide('databaseUrl', url.href);
}
