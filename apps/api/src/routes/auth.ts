import { demoLoginSchema, loginSchema } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../env';
import {
  authenticate,
  login,
  loginDemo,
  logout,
  SESSION_COOKIE,
  SESSION_SECONDS,
} from '../lib/auth';
import type { Db } from '../lib/db';
import { AppError } from '../lib/errors';

export function authRoutes(app: FastifyInstance, db: Db, env: Env): void {
  const cookie = {
    path: '/',
    httpOnly: true,
    // Outros sites não conseguem disparar ações com a sessão de quem está logado
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
  } as const;

  // O limite por IP não segura um ataque vindo de muitos endereços contra a mesma conta
  const checkAccountLimit = app.createRateLimit({
    max: 50,
    timeWindow: '1 hour',
    keyGenerator: (request) => `login:${loginSchema.parse(request.body).email}`,
  });

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { email, password } = loginSchema.parse(request.body);
      const limit = await checkAccountLimit(request);
      if (!limit.isAllowed && limit.isExceeded) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Aguarde e tente de novo.');
      }
      const { token, user } = await login(db, email, password);
      reply.setCookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_SECONDS });
      return user;
    },
  );

  if (env.DEMO_MODE) {
    app.post(
      '/auth/demo',
      { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
      async (request, reply) => {
        const { role } = demoLoginSchema.parse(request.body);
        const { token, user } = await loginDemo(db, role);
        reply.setCookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_SECONDS });
        return user;
      },
    );
  }

  app.post('/auth/logout', async (request, reply) => {
    await logout(db, request.cookies[SESSION_COOKIE]);
    return reply.clearCookie(SESSION_COOKIE, cookie).code(204).send();
  });

  app.get('/auth/me', { onRequest: authenticate(db) }, async (request) => request.user);
}
