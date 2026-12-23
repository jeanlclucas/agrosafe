import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { type App, clientFor, createApp, createPerson, createUser, db, tryLogin } from './helpers';

let app: App;
let operator: Awaited<ReturnType<typeof clientFor>>;
let manager: Awaited<ReturnType<typeof clientFor>>;

beforeAll(async () => {
  app = await createApp();
  [operator, manager] = await Promise.all([clientFor(app, 'OPERATOR'), clientFor(app, 'MANAGER')]);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const ID = '00000000-0000-4000-8000-000000000000';
const PUBLIC = ['POST /auth/login', 'POST /auth/logout', 'POST /auth/demo'];

/** Lê as rotas do próprio código, para que uma rota nova já entre no teste. */
const routesFolder = new URL('../src/routes/', import.meta.url);
const routes = readdirSync(routesFolder).flatMap((file) =>
  [
    ...readFileSync(new URL(file, routesFolder), 'utf8').matchAll(
      /app\.(get|post|put|patch|delete)\(\s*'([^']+)'/g,
    ),
  ].map(([, method, path]) => ({
    method: method!.toUpperCase() as 'GET' | 'POST',
    path: path!,
  })),
);

const env = (overrides = {}) =>
  loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: inject('databaseUrl'),
    FACE_KEY: randomBytes(32).toString('base64'),
    ...overrides,
  });

describe('segurança', () => {
  it('nenhuma rota responde sem login, fora entrar e sair', async () => {
    expect(routes.length).toBeGreaterThan(30);
    for (const { method, path } of routes) {
      if (PUBLIC.includes(`${method} ${path}`)) continue;
      const response = await app.inject({ method, url: `/api${path.replace(':id', ID)}` });
      expect(response.statusCode, `${method} ${path}`).toBe(401);
    }
  });

  it('recusa sessão inventada', async () => {
    const cookies = { agrosafe_session: randomBytes(32).toString('base64url') };
    expect((await app.inject({ url: '/api/people', cookies })).statusCode).toBe(401);
  });

  it('gestor e porteiro não chegam às funções do administrador', async () => {
    for (const { call } of [operator, manager]) {
      expect((await call('GET', '/users')).status).toBe(403);
      expect((await call('POST', '/users', {})).status).toBe(403);
      expect((await call('PATCH', `/users/${ID}`, { role: 'ADMIN' })).status).toBe(403);
      expect((await call('GET', '/audit')).status).toBe(403);
    }
  });

  it('trata tentativa de injeção de SQL como texto', async () => {
    await createPerson();
    for (const attack of ["' OR '1'='1", '\'; DROP TABLE "Person"; --', '%']) {
      const { status, body } = await operator.call(
        'GET',
        `/people?q=${encodeURIComponent(attack)}`,
      );
      expect(status).toBe(200);
      expect(body.total).toBe(0);
    }
    expect((await operator.call('GET', '/dashboard?days=7;SELECT%201')).status).toBe(400);
    expect(await db.person.count()).toBeGreaterThan(0);
  });

  it('recusa campos que a tela não envia', async () => {
    const { id } = await createPerson();
    const patch = { fullName: 'Outro Nome', createdAt: '2020-01-01', anonymizedAt: null };
    expect((await manager.call('PATCH', `/people/${id}`, patch)).status).toBe(400);
  });

  it('não deixa dados pessoais no cache e envia cabeçalhos de proteção', async () => {
    const login = await tryLogin(app, operator.user.email);
    const cookies = { agrosafe_session: login.cookies[0]!.value };
    const { headers } = await app.inject({ url: '/api/people', cookies });
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('não aceita chamadas de outro site', async () => {
    const headers = { origin: 'https://site-malicioso.example' };
    const response = await app.inject({ url: '/api/health', headers });
    expect(response.headers['access-control-allow-origin']).not.toBe(headers.origin);
  });

  it('segura muitas tentativas na mesma conta, mesmo vindas de vários endereços', async () => {
    const { email } = await createUser('OPERATOR');
    const statuses = [];
    // Uma por vez, para não ocupar toda a CPU com o cálculo das senhas
    for (let i = 0; i < 51; i++) {
      statuses.push((await tryLogin(app, email, 'errada', `10.9.0.${i}`)).statusCode);
    }
    expect(statuses.slice(0, 50).every((status) => status === 401)).toBe(true);
    expect(statuses[50]).toBe(429);
  });

  it('não acredita em um endereço falso enviado pelo visitante', async () => {
    const address = async (TRUSTED_PROXIES: string) => {
      const server = await buildApp(env({ TRUSTED_PROXIES }));
      let ip = '';
      server.addHook('onRequest', async (request) => void (ip = request.ip));
      await server.inject({
        url: '/api/health',
        remoteAddress: '10.0.0.1',
        headers: { 'x-forwarded-for': '6.6.6.6, 200.1.1.1' },
      });
      await server.close();
      return ip;
    };
    expect(await address('0')).toBe('10.0.0.1');
    expect(await address('1')).toBe('200.1.1.1');
  });

  it('sem NODE_ENV, o cookie só trafega por HTTPS', async () => {
    expect(env({ NODE_ENV: undefined }).NODE_ENV).toBe('production');
    const server = await buildApp({ ...env(), NODE_ENV: 'production' });
    const response = await tryLogin(server, operator.user.email);
    await server.close();
    expect(response.cookies[0]).toMatchObject({ secure: true, httpOnly: true, sameSite: 'Strict' });
  });
});
