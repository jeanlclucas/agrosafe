import { buildApp } from './app';
import { loadEnv } from './env';
import { createDb } from './lib/db';
import { resetDemo } from './lib/demo';

const DAY_MS = 24 * 60 * 60 * 1000;

const env = loadEnv(process.env);
const app = await buildApp(env);

if (env.DEMO_MODE) {
  const db = createDb(env.DATABASE_URL);
  await resetDemo(db);
  const timer = setInterval(
    () => void resetDemo(db).catch((error) => app.log.error(error)),
    DAY_MS,
  );
  app.addHook('onClose', async () => {
    clearInterval(timer);
    await db.$disconnect();
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ host: env.HOST, port: env.PORT });
