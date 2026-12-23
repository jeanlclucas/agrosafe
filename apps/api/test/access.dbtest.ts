import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type App,
  clientFor,
  createApp,
  createFarm,
  createPerson,
  createVehicle,
  db,
} from './helpers';

type Client = Awaited<ReturnType<typeof clientFor>>;
const HOUR = 3_600_000;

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

const enter = (payload: object, client = operator) =>
  client.call('POST', '/access/entries', payload);
const leave = (payload: object, client = operator) => client.call('POST', '/access/exits', payload);

async function scenario() {
  const [farmA, farmB, person, vehicle] = await Promise.all([
    createFarm(24),
    createFarm(48),
    createPerson(),
    createVehicle(),
  ]);
  return { farmA: farmA.id, farmB: farmB.id, personId: person.id, vehicleId: vehicle.id };
}

/** Recua no tempo tudo o que já aconteceu com a pessoa e o veículo. */
const rewind = async (ids: { personId: string; vehicleId: string }, hours: number) => {
  const { personId, vehicleId } = ids;
  await db.$executeRaw`
    UPDATE "Stay" SET "enteredAt" = "enteredAt" - ${hours} * INTERVAL '1 hour',
                      "leftAt" = "leftAt" - ${hours} * INTERVAL '1 hour'
    WHERE "personId" = ${personId}::uuid OR "vehicleId" = ${vehicleId}::uuid`;
};

describe('entrada', () => {
  it('bloqueia em outra granja após a saída e libera quando o prazo do destino termina', async () => {
    const { farmA, farmB, ...ids } = await scenario();
    const { personId } = ids;

    expect((await enter({ farmId: farmA, personId })).body.decision).toBe('ALLOWED');
    const { body: exit } = await leave({ farmId: farmA, personId });

    const blocked = await enter({ farmId: farmB, personId });
    expect(blocked.status).toBe(201);
    expect(blocked.body).toMatchObject({
      decision: 'BLOCKED',
      blocks: [{ subject: 'PERSON', reason: 'DOWNTIME_ACTIVE', originFarm: { id: farmA } }],
    });
    expect(Date.parse(blocked.body.blocks[0].releaseAt)).toBe(Date.parse(exit.leftAt) + 48 * HOUR);
    expect(await db.stay.count({ where: { personId, leftAt: null } })).toBe(0);

    await rewind(ids, 47);
    expect((await enter({ farmId: farmB, personId })).body.decision).toBe('BLOCKED');
    await rewind(ids, 1);
    expect((await enter({ farmId: farmB, personId })).body.decision).toBe('ALLOWED');
  });

  it('libera o retorno à mesma granja', async () => {
    const { farmA, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    await leave({ farmId: farmA, personId });
    expect((await enter({ farmId: farmA, personId })).body.decision).toBe('ALLOWED');
  });

  it('bloqueia o veículo em vazio mesmo com outro motorista', async () => {
    const { farmA, farmB, personId, vehicleId } = await scenario();
    const other = await createPerson();
    await enter({ farmId: farmA, personId, vehicleId });
    await leave({ farmId: farmA, personId, vehicleId });

    const { body } = await enter({ farmId: farmB, personId: other.id, vehicleId });
    expect(body.decision).toBe('BLOCKED');
    expect(body.blocks).toHaveLength(1);
    expect(body.blocks[0].subject).toBe('VEHICLE');
  });

  it('recusa quem já está dentro e cadastros inativos', async () => {
    const { farmA, farmB, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    expect(await enter({ farmId: farmA, personId })).toMatchObject({
      status: 409,
      body: { code: 'ALREADY_INSIDE' },
    });

    const inactive = await createPerson();
    await db.person.update({ where: { id: inactive.id }, data: { active: false } });
    expect(await enter({ farmId: farmB, personId: inactive.id })).toMatchObject({
      status: 409,
      body: { code: 'INACTIVE' },
    });
  });

  it('aceita só uma de várias entradas simultâneas em granjas diferentes', async () => {
    const { farmA, farmB, personId } = await scenario();
    const results = await Promise.all(
      [farmA, farmB, farmA, farmB].map((farmId) => enter({ farmId, personId })),
    );
    expect(results.filter(({ body }) => body.decision === 'ALLOWED')).toHaveLength(1);
    expect(results.every(({ status }) => status < 500)).toBe(true);
    expect(await db.stay.count({ where: { personId, leftAt: null } })).toBe(1);
  });
});

describe('liberação excepcional', () => {
  const override = { justification: 'Emergência veterinária no aviário 2' };

  async function blockedPerson() {
    const data = await scenario();
    await enter({ farmId: data.farmA, personId: data.personId });
    await leave({ farmId: data.farmA, personId: data.personId });
    return { farmId: data.farmB, personId: data.personId };
  }

  it('só é permitida ao gestor', async () => {
    const entry = { ...(await blockedPerson()), override };
    expect((await enter(entry, operator)).status).toBe(403);
    expect((await enter(entry, admin)).status).toBe(403);
    const { body } = await enter(entry, manager);
    expect(body).toMatchObject({ decision: 'OVERRIDDEN', justification: override.justification });
    expect(body.blocks).toHaveLength(1);
    expect(await db.auditLog.count({ where: { action: 'OVERRIDE', entityId: body.id } })).toBe(1);
  });

  it('exige justificativa', async () => {
    const entry = await blockedPerson();
    const { status } = await enter({ ...entry, override: { justification: ' ok ' } }, manager);
    expect(status).toBe(400);
  });

  it('não dispensa uma saída que falta registrar', async () => {
    const { farmA, farmB, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    const { body } = await enter({ farmId: farmB, personId, override }, manager);
    expect(body).toMatchObject({
      decision: 'BLOCKED',
      justification: null,
      blocks: [{ reason: 'EXIT_NOT_RECORDED', releaseAt: null }],
    });
  });
});

describe('saída', () => {
  it('não pode ser registrada duas vezes', async () => {
    const { farmA, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    const results = await Promise.all([1, 2, 3].map(() => leave({ farmId: farmA, personId })));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
  });

  it('desfaz a saída da pessoa se a do veículo falhar', async () => {
    const { farmA, personId, vehicleId } = await scenario();
    await enter({ farmId: farmA, personId });
    expect((await leave({ farmId: farmA, personId, vehicleId })).status).toBe(409);
    expect(await db.stay.count({ where: { personId, leftAt: null } })).toBe(1);
  });

  it('pode ser corrigida só pelo gestor e dentro de um horário possível', async () => {
    const { farmA, ...ids } = await scenario();
    await enter({ farmId: farmA, personId: ids.personId });
    await rewind(ids, 10);

    const fix = (hoursAgo: number, client = manager) => {
      const leftAt = new Date(Date.now() - hoursAgo * HOUR);
      const correction = { leftAt, justification: 'Portaria sem energia na hora da saída' };
      return leave({ farmId: farmA, personId: ids.personId, correction }, client);
    };
    expect((await fix(5, operator)).status).toBe(403);
    expect((await fix(11)).status).toBe(400);
    expect((await fix(-1)).status).toBe(400);
    expect((await fix(5)).status).toBe(200);
  });
});

describe('consultas', () => {
  it('lista quem está dentro e filtra o histórico', async () => {
    const { farmA, farmB, personId, vehicleId } = await scenario();
    await enter({ farmId: farmA, personId, vehicleId });
    await enter({ farmId: farmB, personId });

    const inside = await operator.call('GET', `/access/inside?farmId=${farmA}`);
    expect(inside.body.total).toBe(2);

    const history = await operator.call(
      'GET',
      `/access/attempts?personId=${personId}&decision=BLOCKED`,
    );
    expect(history.body.total).toBe(1);
    expect(history.body.items[0].farm.name).toBe('Granja Teste');
  });
});

describe('garantias do banco', () => {
  it('impede duas permanências abertas mesmo sem passar pela API', async () => {
    const { farmA, farmB, personId } = await scenario();
    const { body } = await enter({ farmId: farmA, personId });
    await expect(
      db.stay.create({
        data: { attemptId: body.id, farmId: farmB, personId, enteredAt: new Date() },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('consultas da portaria e do painel', () => {
  it('informa onde a pessoa e o veículo estão', async () => {
    const { farmA, personId, vehicleId } = await scenario();
    const situation = async () =>
      (await operator.call('GET', `/access/situation?personId=${personId}&vehicleId=${vehicleId}`))
        .body;
    expect(await situation()).toEqual({ person: null, vehicle: null });
    await enter({ farmId: farmA, personId, vehicleId });
    expect(await situation()).toMatchObject({
      person: { farm: { id: farmA } },
      vehicle: { farm: { id: farmA } },
    });
  });

  it('filtra o histórico pelo nome e informa a saída', async () => {
    const { farmA, personId } = await scenario();
    await db.person.update({ where: { id: personId }, data: { fullName: 'Zuleica Única' } });
    await enter({ farmId: farmA, personId });
    await leave({ farmId: farmA, personId });
    const { body } = await operator.call('GET', '/access/attempts?q=zuleica');
    expect(body.total).toBe(1);
    expect(body.items[0].stays[0].leftAt).toBeTruthy();
  });

  it('exporta só para gestor ou administrador e registra na auditoria', async () => {
    const { farmA, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    const path = `/access/attempts/export?farmId=${farmA}`;
    expect((await operator.call('GET', path)).status).toBe(403);

    const { status, text } = await manager.call('GET', path);
    expect(status).toBe(200);
    expect(text.trim().split('\r\n')).toHaveLength(2);
    expect(text).toContain('Pessoa Teste');
    // O CPF completo não sai do sistema
    const { cpf } = await db.person.findUniqueOrThrow({ where: { id: personId } });
    expect(text).not.toContain(cpf);
    expect(text).toContain('***');
    const log = await db.auditLog.findFirst({
      where: { userId: manager.user.id, action: 'EXPORT' },
    });
    expect(log?.details).toMatchObject({ rows: 1 });
  });

  it('grava o horário certo, qualquer que seja o fuso do servidor do banco', async () => {
    const { farmA, personId } = await scenario();
    await enter({ farmId: farmA, personId });
    const [row] = await db.$queryRaw<{ seconds: number }[]>`
      SELECT abs(extract(epoch FROM now() - "attemptedAt"))::float AS seconds
      FROM "AccessAttempt" WHERE "personId" = ${personId}::uuid`;
    expect(row?.seconds).toBeLessThan(60);
  });

  it('resume o movimento, com um item para cada dia do período', async () => {
    const { farmA, farmB, personId } = await scenario();
    const before = (await operator.call('GET', '/dashboard?days=7')).body;
    await enter({ farmId: farmA, personId });
    await leave({ farmId: farmA, personId });
    await enter({ farmId: farmB, personId });
    const after = (await operator.call('GET', '/dashboard?days=7')).body;

    expect(after.byDay).toHaveLength(7);
    // Outros arquivos de teste gravam no mesmo banco ao mesmo tempo
    expect(after.byDay[6].entries).toBeGreaterThan(before.byDay[6].entries);
    expect(after.byDay[6].blocked).toBeGreaterThan(before.byDay[6].blocked);
    expect(after.inDowntime).toBeGreaterThan(0);
    expect((await operator.call('GET', '/dashboard?days=8')).status).toBe(400);
  });
});
