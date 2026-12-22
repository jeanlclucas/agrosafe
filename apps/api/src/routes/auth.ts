import { loginSchema } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../env';
import { authenticate, login, logout, SESSION_COOKIE, SESSION_SECONDS } from '../lib/auth';
import type { Db } from '../lib/db';

export function authRoutes(app: FastifyInstance, db: Db, env: Env): void {
  const cookie = {
    path: '/',
    httpOnly: true,
    // Outros sites não conseguem disparar ações com a sessão de quem está logado
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
  } as const;

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { email, password } = loginSchema.parse(request.body);
      const { token, user } = await login(db, email, password);
      reply.setCookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_SECONDS });
      return user;
    },
  );

  app.post('/auth/logout', async (request, reply) => {
    await logout(db, request.cookies[SESSION_COOKIE]);
    return reply.clearCookie(SESSION_COOKIE, cookie).code(204).send();
  });

  app.get('/auth/me', { onRequest: authenticate(db) }, async (request) => request.user);
}
