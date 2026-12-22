import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadEnv } from './env';

const FACE_KEY = Buffer.alloc(32).toString('base64');
const app = await buildApp(
  loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://localhost/sem-uso', FACE_KEY }),
);
afterAll(() => app.close());

describe('API', () => {
  it('informa que está no ar', async () => {
    const response = await app.inject('/api/health');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok' });
  });

  it('envia cabeçalhos de segurança e só autoriza a origem da interface', async () => {
    const response = await app.inject({
      url: '/api/health',
      headers: { origin: 'https://outro-site.example' },
    });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('loadEnv', () => {
  it('aponta a variável inválida', () => {
    expect(() => loadEnv({ PORT: 'abc', DATABASE_URL: 'postgresql://localhost/x' })).toThrow(
      /PORT/,
    );
  });

  it('prefere API_PORT e usa PORT quando ela não existe', () => {
    const base = { FACE_KEY, PORT: '8080', DATABASE_URL: 'postgresql://localhost/x' };
    expect(loadEnv(base).PORT).toBe(8080);
    expect(loadEnv({ ...base, API_PORT: '3333' }).PORT).toBe(3333);
  });
});
