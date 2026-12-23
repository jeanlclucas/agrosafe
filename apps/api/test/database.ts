import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createDb } from '../src/lib/db';

/**
 * Recria um banco só para testes, no mesmo servidor do .env, e devolve o endereço dele.
 * O banco de uso não é tocado.
 */
export async function recreateDatabase(
  name: 'agrosafe_test' | 'agrosafe_e2e' | 'agrosafe_demo',
): Promise<string> {
  const envFile = new URL('../../../.env', import.meta.url);
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');

  const server = createDb(process.env.DATABASE_URL);
  try {
    await server.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await server.$executeRawUnsafe(`CREATE DATABASE ${name}`);
  } finally {
    await server.$disconnect();
  }

  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${name}`;
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
  return url.href;
}
