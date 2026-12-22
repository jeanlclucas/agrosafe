import { buildApp } from './app';
import { loadEnv } from './env';

const env = loadEnv(process.env);
const app = await buildApp(env);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ host: env.HOST, port: env.PORT });
