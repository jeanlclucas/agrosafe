import type { HealthResponse } from '@agrosafe/shared';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { version } from '../package.json';
import type { Env } from './env';
import { authenticate } from './lib/auth';
import { createDb } from './lib/db';
import { restrictDemo } from './lib/demo';
import { registerErrorHandlers } from './lib/errors';
import { accessRoutes } from './routes/access';
import { authRoutes } from './routes/auth';
import { companyRoutes } from './routes/companies';
import { dashboardRoutes } from './routes/dashboard';
import { faceRoutes } from './routes/faces';
import { farmRoutes } from './routes/farms';
import { peopleRoutes } from './routes/people';
import { userRoutes } from './routes/users';
import { vehicleRoutes } from './routes/vehicles';

/** Monta a API sem abrir a porta, para que os testes possam usá-la direto. */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    // Só os últimos endereços da lista vêm da hospedagem; o resto o visitante pode inventar
    trustProxy: (_address, hop) => hop < env.TRUSTED_PROXIES,
    logger: env.NODE_ENV !== 'test' && {
      serializers: {
        // Sem os parâmetros da busca, que podem ter nomes de pessoas
        req: ({ method, url, ip }: FastifyRequest) => ({ method, url: url.split('?')[0], ip }),
      },
    },
  });
  const db = createDb(env.DATABASE_URL);
  app.addHook('onClose', () => db.$disconnect());
  registerErrorHandlers(app);

  await app.register(helmet);
  await app.register(cors, {
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  await app.register(cookie);
  // Limite geral por IP, folgado para o uso normal. O login e o rosto têm limites próprios
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });

  await app.register(
    async (api) => {
      // Dados pessoais não podem ficar guardados no navegador nem em servidores no caminho
      api.addHook('onSend', async (_request, reply) => {
        reply.header('Cache-Control', 'no-store');
      });
      api.get('/health', async (): Promise<HealthResponse> => ({
        status: 'ok',
        version,
        demo: env.DEMO_MODE,
      }));
      authRoutes(api, db, env);

      // Tudo o que for registrado aqui dentro exige login
      await api.register(async (secured) => {
        secured.addHook('onRequest', authenticate(db));
        if (env.DEMO_MODE) secured.addHook('onRequest', restrictDemo);
        farmRoutes(secured, db);
        companyRoutes(secured, db);
        peopleRoutes(secured, db);
        vehicleRoutes(secured, db);
        userRoutes(secured, db);
        accessRoutes(secured, db, env.DEMO_MODE);
        faceRoutes(secured, db, env.FACE_KEY);
        dashboardRoutes(secured, db);
      });
    },
    { prefix: '/api' },
  );

  return app;
}
