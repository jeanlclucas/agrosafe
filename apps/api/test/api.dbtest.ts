import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type App,
  clientFor,
  createApp,
  createFarm,
  createPerson,
  createUser,
  db,
  randomCpf,
  tryLogin,
} from './helpers';

type Client = Awaited<ReturnType<typeof clientFor>>;

let app: App;
let operator: Client;
let manager: Client;
let admin: Client;

beforeAll(async () => {
  app = await createApp();
  [operator, manager, admin] = await Promise.all([
    clientFor(app, 'OPERATOR'),
    clientFor(app, 'MANAGER'),
    clientFor(app, 'ADMIN'),
  ]);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

describe('sessão', () => {
  it('usa cookie protegido e não grava o token no banco', async () => {
    const response = await tryLogin(app, operator.user.email);
    const cookie = response.cookies[0];
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
    expect(response.body).not.toContain('passwordHash');
    expect(await db.session.count({ where: { tokenHash: cookie?.value } })).toBe(0);
  });

  it('responde igual para senha errada, e-mail inexistente e conta inativa', async () => {
    const inactive = await createUser('OPERATOR');
    await db.user.update({ where: { id: inactive.id }, data: { active: false } });
    const responses = await Promise.all([
      tryLogin(app, operator.user.email, 'errada'),
      tryLogin(app, 'ninguem@teste.example'),
      tryLogin(app, inactive.email),
    ]);
    expect(responses.map(({ statusCode }) => statusCode)).toEqual([401, 401, 401]);
    expect(new Set(responses.map(({ body }) => body)).size).toBe(1);
  });

  it('deixa de valer ao sair, expirar ou desativar a conta', async () => {
    const [left, expired, disabled] = await Promise.all([
      clientFor(app, 'OPERATOR'),
      clientFor(app, 'OPERATOR'),
      clientFor(app, 'OPERATOR'),
    ]);
    expect((await left.call('GET', '/auth/me')).body.id).toBe(left.user.id);
    await left.call('POST', '/auth/logout');
    await db.session.updateMany({
      where: { userId: expired.user.id },
      data: { expiresAt: new Date(0) },
    });
    await admin.call('PATCH', `/users/${disabled.user.id}`, { active: false });

    for (const client of [left, expired, disabled]) {
      expect((await client.call('GET', '/farms')).status).toBe(401);
    }
  });

  it('limita as tentativas de login', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await tryLogin(app, 'ninguem@teste.example', 'x', '192.0.2.1')).statusCode);
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('permissões', () => {
  it.each([
    ['GET', '/farms'],
    ['GET', '/companies'],
    ['GET', '/people'],
    ['POST', '/people/lookup'],
    ['GET', '/vehicles'],
    ['GET', '/users'],
    ['POST', '/access/entries'],
    ['POST', '/access/exits'],
    ['GET', '/access/inside'],
    ['GET', '/access/attempts'],
    ['GET', '/audit'],
  ] as const)('%s %s exige login', async (method, path) => {
    expect((await app.inject({ method, url: `/api${path}` })).statusCode).toBe(401);
  });

  it('respeita o perfil de cada usuário', async () => {
    const farm = await createFarm();
    const change = { downtimeHours: 0 };
    expect((await operator.call('PATCH', `/farms/${farm.id}`, change)).status).toBe(403);
    expect((await operator.call('POST', '/farms', {})).status).toBe(403);
    expect((await manager.call('PATCH', `/farms/${farm.id}`, change)).status).toBe(200);
    expect((await manager.call('GET', '/users')).status).toBe(403);
    expect((await manager.call('GET', '/audit')).status).toBe(403);
    expect((await admin.call('GET', '/audit')).status).toBe(200);
  });

  it('não deixa o administrador se rebaixar ou se desativar', async () => {
    const path = `/users/${admin.user.id}`;
    expect((await admin.call('PATCH', path, { role: 'OPERATOR' })).status).toBe(409);
    expect((await admin.call('PATCH', path, { active: false })).status).toBe(409);
  });
});

describe('cadastros', () => {
  it('protege o CPF e registra a criação na auditoria', async () => {
    const cpf = randomCpf();
    const person = { fullName: 'Maria Souza', cpf, type: 'VISITOR' };
    const created = await operator.call('POST', '/people', person);
    expect(created.status).toBe(201);
    expect(JSON.stringify(created.body)).not.toContain(cpf);

    const path = `/people/${created.body.id}`;
    expect((await operator.call('GET', path)).body.cpf).toContain('***');
    expect((await manager.call('GET', path)).body.cpf).toBe(cpf);
    expect((await operator.call('POST', '/people/lookup', { cpf })).body.id).toBe(created.body.id);
    expect((await operator.call('POST', '/people', person)).status).toBe(409);

    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: created.body.id } });
    expect(log).toMatchObject({ action: 'CREATE', userId: operator.user.id });
  });

  it('explica os campos inválidos', async () => {
    const { status, body } = await operator.call('POST', '/people', {
      fullName: 'Maria Souza',
      cpf: '111.111.111-11',
      type: 'VISITOR',
    });
    expect(status).toBe(400);
    expect(body.issues).toEqual([{ field: 'cpf', message: 'CPF inválido' }]);
  });

  it('recusa campos desconhecidos, referências inexistentes e alterações vazias', async () => {
    const person = await createPerson();
    const path = `/people/${person.id}`;
    expect((await manager.call('PATCH', path, { id: randomUUID() })).status).toBe(400);
    expect((await manager.call('PATCH', path, { companyId: randomUUID() })).status).toBe(400);
    expect((await manager.call('PATCH', path, {})).status).toBe(400);
    expect((await manager.call('PATCH', `/people/${randomUUID()}`, { active: false })).status).toBe(
      404,
    );
    expect((await manager.call('GET', '/people/abc')).status).toBe(400);
  });

  it('cria e altera granjas, empresas e veículos', async () => {
    const farm = await manager.call('POST', '/farms', {
      name: 'Granja Nova',
      code: randomUUID().slice(0, 18),
      city: 'Toledo',
      state: 'pr',
      downtimeHours: 72,
    });
    expect(farm).toMatchObject({ status: 201, body: { state: 'PR', downtimeHours: 72 } });

    const company = await manager.call('POST', '/companies', {
      name: 'Empresa Nova',
      cnpj: '12.ABC.345/01DE-35',
    });
    expect(company).toMatchObject({ status: 201, body: { cnpj: '12ABC34501DE35' } });

    const vehicle = await operator.call('POST', '/vehicles', {
      plate: 'xyz-9a87',
      model: 'Hilux',
      type: 'Caminhonete',
      companyId: company.body.id,
    });
    expect(vehicle).toMatchObject({ status: 201, body: { plate: 'XYZ9A87' } });

    const path = `/vehicles/${vehicle.body.id}`;
    const changed = await manager.call('PATCH', path, { active: false, companyId: null });
    expect(changed.body).toMatchObject({ active: false, companyId: null });
    expect((await operator.call('GET', '/vehicles?q=xyz9&active=true')).body.total).toBe(0);
    expect((await operator.call('GET', '/vehicles?q=xyz9&active=false')).body.total).toBe(1);
  });

  it('mantém um único consentimento ativo e permite revogar', async () => {
    const { id } = await createPerson();
    const path = `/people/${id}/consent`;
    expect((await operator.call('POST', path)).status).toBe(201);
    expect((await operator.call('POST', path)).status).toBe(409);
    expect((await operator.call('DELETE', path)).status).toBe(204);
    expect((await operator.call('DELETE', path)).status).toBe(404);
    expect((await operator.call('POST', path)).status).toBe(201);
  });

  it('cria usuário sem expor a senha, e trocar a senha encerra as sessões', async () => {
    const password = 'uma-senha-longa';
    const email = `${randomUUID()}@TESTE.example`;
    const created = await admin.call('POST', '/users', {
      name: 'Usuário Novo',
      email,
      password,
      role: 'OPERATOR',
    });
    expect(created.status).toBe(201);
    expect(JSON.stringify(created.body)).not.toMatch(/password|argon2/i);

    const client = await clientFor(app, 'OPERATOR');
    await admin.call('PATCH', `/users/${client.user.id}`, { password: 'outra-senha-longa' });
    expect((await client.call('GET', '/auth/me')).status).toBe(401);
    expect((await tryLogin(app, client.user.email, 'outra-senha-longa')).statusCode).toBe(200);
  });
});
