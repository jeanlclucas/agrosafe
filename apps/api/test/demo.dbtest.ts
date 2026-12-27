import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { createDb, type Db } from '../src/lib/db';
import { resetDemo } from '../src/lib/demo';
import { recreateDatabase } from './database';
import { type App, createApp, randomCpf } from './helpers';

const ID = '00000000-0000-4000-8000-000000000000';
let app: App;
let db: Db;
let cookies: Record<string, string>;

// Banco próprio: recriar os exemplos apagaria os dados dos outros testes
beforeAll(async () => {
  const databaseUrl = await recreateDatabase('agrosafe_demo');
  db = createDb(databaseUrl);
  await resetDemo(db);
  app = await buildApp(
    loadEnv({
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      FACE_KEY: randomBytes(32).toString('base64'),
      DEMO_MODE: 'true',
    }),
  );
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/demo',
    payload: { role: 'MANAGER' },
  });
  expect(response.statusCode).toBe(200);
  cookies = { [response.cookies[0]!.name]: response.cookies[0]!.value };
}, 30_000);
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

describe('demonstração', () => {
  it('só existe quando é ligada', async () => {
    const normal = await createApp();
    const payload = { role: 'MANAGER' };
    const response = await normal.inject({ method: 'POST', url: '/api/auth/demo', payload });
    expect(response.statusCode).toBe(404);
    expect((await normal.inject('/api/health')).json().demo).toBe(false);
    expect((await app.inject('/api/health')).json().demo).toBe(true);
    await normal.close();
  });

  it('não abre a conta de administrador', async () => {
    const payload = { role: 'ADMIN' };
    const response = await app.inject({ method: 'POST', url: '/api/auth/demo', payload });
    expect(response.statusCode).toBe(400);
  });

  it('recusa rosto e qualquer mudança nos cadastros', async () => {
    const vector = Array.from({ length: 128 }, () => 0.1);
    const blocked = [
      ['POST', '/people', { fullName: 'Alguém Real', cpf: randomCpf(), type: 'VISITOR' }],
      ['PATCH', `/people/${ID}`, { fullName: 'Outro Nome' }],
      ['POST', `/people/${ID}/consent`, undefined],
      ['PUT', `/people/${ID}/face`, { samples: [vector] }],
      ['POST', '/faces/identify', { vector }],
      ['POST', '/vehicles', {}],
      ['POST', '/farms', {}],
      ['POST', '/companies', {}],
      ['POST', '/users', {}],
    ] as const;
    for (const [method, path, payload] of blocked) {
      const response = await app.inject({ method, url: `/api${path}`, payload, cookies });
      expect(response.json().code, path).toBe('DEMO_READ_ONLY');
    }
  });

  it('não guarda o texto livre de um visitante no histórico nem na auditoria', async () => {
    const text = 'Um recado ofensivo para o próximo visitante';
    const send = async (path: string, payload: object) => {
      const response = await app.inject({
        method: 'POST',
        url: `/api/access/${path}`,
        payload,
        cookies,
      });
      expect(response.statusCode, response.body).toBeLessThan(300);
      return response.json();
    };

    // Está em vazio: a liberação exige justificativa
    const blocked = await db.person.findFirstOrThrow({ where: { fullName: 'Patrícia Lemos' } });
    const farm = await db.farm.findFirstOrThrow({ where: { name: 'Granja Boa Vista' } });
    const attempt = await send('entries', {
      personId: blocked.id,
      farmId: farm.id,
      override: { justification: text },
    });
    expect(attempt).toMatchObject({
      decision: 'OVERRIDDEN',
      justification: 'Texto não guardado na demonstração.',
    });

    await send('exits', {
      personId: blocked.id,
      farmId: farm.id,
      correction: { leftAt: attempt.attemptedAt, justification: text },
    });

    const saved = JSON.stringify([await db.accessAttempt.findMany(), await db.auditLog.findMany()]);
    expect(saved).toContain('Texto não guardado na demonstração.');
    expect(saved).not.toContain(text);
  });

  it('continua exigindo uma justificativa válida', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/access/entries',
      payload: { personId: ID, farmId: ID, override: { justification: 'curta' } },
      cookies,
    });
    expect(response.statusCode).toBe(400);
  });

  it('registra uma saída e volta ao início ao ser recriada', async () => {
    const find = () =>
      db.stay.findFirstOrThrow({ where: { person: { fullName: 'Carlos Menezes' } } });
    const { personId, farmId } = await find();
    const payload = { personId, farmId };
    const response = await app.inject({
      method: 'POST',
      url: '/api/access/exits',
      payload,
      cookies,
    });
    expect(response.statusCode).toBeLessThan(300);
    expect((await find()).leftAt).not.toBeNull();

    await resetDemo(db);
    expect((await find()).leftAt).toBeNull();
    expect(await db.user.count()).toBe(3);
    expect(await db.accessAttempt.count()).toBeGreaterThan(200);
  });

  it('não apaga um banco com dados que não são de exemplo', async () => {
    const { id } = await db.user.create({
      data: { name: 'Real', email: 'real@empresa.example', role: 'ADMIN', passwordHash: 'x' },
    });
    await expect(resetDemo(db)).rejects.toThrow('não são de exemplo');
    expect(await db.user.count()).toBe(4);
    await db.user.delete({ where: { id } });
  });
});
