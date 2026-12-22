import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { buildApp } from '../apps/api/src/app';
import { loadEnv } from '../apps/api/src/env';
import { recreateDatabase } from '../apps/api/test/database';
import { API_PORT, PASSWORD, WEB_PORT } from './accounts';

// Sobe o sistema como em produção, com um banco novo e os dados de exemplo
process.env.DATABASE_URL = await recreateDatabase('agrosafe_e2e');
process.env.SEED_PASSWORD = PASSWORD;
process.env.API_PORT = String(API_PORT);
await import('../apps/api/prisma/seed');
// Só para os prints do README: os testes contam com um histórico pequeno
if (process.env.DEMO) await import('../apps/api/prisma/demo');

const api = await buildApp(
  loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: process.env.DATABASE_URL,
    FACE_KEY: randomBytes(32).toString('base64'),
    WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
  }),
);
await api.listen({ host: '127.0.0.1', port: API_PORT });

const root = fileURLToPath(new URL('../apps/web', import.meta.url));
// Pasta própria, para não apagar um build feito para publicar
const outDir = 'dist/e2e';
await build({ root, build: { outDir }, logLevel: 'warn' });
await preview({ root, build: { outDir }, preview: { port: WEB_PORT, strictPort: true } });
