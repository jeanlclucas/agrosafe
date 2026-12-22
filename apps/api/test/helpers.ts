import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { isValidCpf, type Role } from '@agrosafe/shared';
import { inject } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { hashPassword } from '../src/lib/auth';
import { createDb } from '../src/lib/db';

const PASSWORD = 'senha-de-teste';

// Cada teste cria os próprios dados, então os arquivos podem rodar ao mesmo tempo
export const db = createDb(inject('databaseUrl'));
export const createApp = () =>
  buildApp(
    loadEnv({
      NODE_ENV: 'test',
      DATABASE_URL: inject('databaseUrl'),
      FACE_KEY: randomBytes(32).toString('base64'),
    }),
  );

export type App = Awaited<ReturnType<typeof createApp>>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export function randomCpf(): string {
  const base = String(randomInt(1, 999_999_999)).padStart(9, '0');
  const cpfs = Array.from({ length: 100 }, (_, digits) => base + String(digits).padStart(2, '0'));
  return cpfs.find(isValidCpf) ?? randomCpf();
}

export async function createUser(role: Role) {
  const email = `${randomUUID()}@teste.example`;
  const passwordHash = await hashPassword(PASSWORD);
  return db.user.create({ data: { name: `Teste ${role}`, email, role, passwordHash } });
}

const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

// IP diferente a cada chamada, para o limite de tentativas não barrar os próprios testes
export const tryLogin = (app: App, email: string, password = PASSWORD, ip = randomIp()) =>
  app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
    remoteAddress: ip,
  });

/** Cria um usuário com o perfil pedido, entra e devolve um cliente já autenticado. */
export async function clientFor(app: App, role: Role) {
  const user = await createUser(role);
  const response = await tryLogin(app, user.email);
  const cookie = response.cookies[0];
  if (!cookie) throw new Error(`Login falhou: ${response.body}`);

  const call = async (method: Method, path: string, payload?: object) => {
    const result = await app.inject({
      method,
      url: `/api${path}`,
      payload,
      cookies: { [cookie.name]: cookie.value },
    });
    const isJson = String(result.headers['content-type']).includes('json');
    return {
      status: result.statusCode,
      text: result.body,
      body: isJson ? result.json() : undefined,
    };
  };
  return { user, call };
}

export const createFarm = (downtimeHours = 48) =>
  db.farm.create({
    data: {
      name: 'Granja Teste',
      code: randomUUID().slice(0, 18),
      city: 'Toledo',
      state: 'PR',
      downtimeHours,
    },
  });

export const createPerson = () =>
  db.person.create({ data: { fullName: 'Pessoa Teste', cpf: randomCpf(), type: 'VISITOR' } });

export const createVehicle = () =>
  db.vehicle.create({
    data: { plate: randomUUID().slice(0, 12), model: 'Caminhão Teste', type: 'Caminhão' },
  });
