import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type App, clientFor, createApp, createFarm, createPerson, db } from './helpers';

type Client = Awaited<ReturnType<typeof clientFor>>;

let app: App;
let operator: Client;
let manager: Client;
let admin: Client;
let personId: string;
let cpf: string | null;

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
beforeEach(async () => {
  ({ id: personId, cpf } = await createPerson());
  await db.person.update({
    where: { id: personId },
    data: { active: false, phone: '44999990000', jobTitle: 'Tratador' },
  });
});

const anonymize = (client = admin) => client.call('POST', `/people/${personId}/anonymize`);

/** Registra uma visita que terminou há tantas horas, ou que ainda não terminou. */
async function visit(hoursSinceExit: number | null) {
  const farm = await createFarm();
  const enteredAt = new Date(Date.now() - 2000 * 3_600_000);
  const attempt = await db.accessAttempt.create({
    data: {
      farmId: farm.id,
      personId,
      operatorId: operator.user.id,
      decision: 'ALLOWED',
      attemptedAt: enteredAt,
    },
  });
  const leftAt = hoursSinceExit === null ? null : new Date(Date.now() - hoursSinceExit * 3_600_000);
  await db.stay.create({
    data: { attemptId: attempt.id, farmId: farm.id, personId, enteredAt, leftAt },
  });
}

describe('apagar dados pessoais', () => {
  it('apaga o que identifica a pessoa e mantém as visitas', async () => {
    await visit(1900);
    await db.lgpdConsent.create({
      data: { personId, recordedById: operator.user.id, version: 'teste' },
    });
    await db.faceTemplate.create({
      data: { personId, recordedById: operator.user.id, model: 'teste', samples: Buffer.from('x') },
    });
    const check = await db.faceCheck.create({
      data: { operatorId: operator.user.id, personId, similarity: 0.9 },
    });

    expect((await anonymize()).status).toBe(204);

    const person = await db.person.findUniqueOrThrow({
      where: { id: personId },
      include: { stays: true, face: true, consents: true },
    });
    expect(person).toMatchObject({
      fullName: 'Pessoa removida',
      cpf: null,
      phone: null,
      jobTitle: null,
      face: null,
    });
    expect(person.stays).toHaveLength(1);
    expect(person.consents[0]?.revokedAt).toBeTruthy();
    expect((await db.faceCheck.findUniqueOrThrow({ where: { id: check.id } })).personId).toBeNull();
    const log = await db.auditLog.findMany({ where: { entityId: personId } });
    expect(log.map(({ action }) => action)).toContain('ANONYMIZE');
    expect(JSON.stringify(log)).not.toContain(cpf);
  });

  it('só é permitido ao administrador', async () => {
    expect((await anonymize(operator)).status).toBe(403);
    expect((await anonymize(manager)).status).toBe(403);
  });

  it('exige o cadastro desativado', async () => {
    await db.person.update({ where: { id: personId }, data: { active: true } });
    expect((await anonymize()).body.code).toBe('STILL_ACTIVE');
  });

  it('recusa quem está dentro ou ainda em vazio, para não burlar o prazo', async () => {
    await visit(1);
    expect((await anonymize()).body.code).toBe('IN_DOWNTIME');
    await visit(null);
    expect((await anonymize()).body.code).toBe('STILL_INSIDE');
  });

  it('não deixa reativar nem alterar depois, e libera o CPF para um cadastro novo', async () => {
    await anonymize();
    const patch = await admin.call('PATCH', `/people/${personId}`, { active: true });
    expect(patch.body.code).toBe('ANONYMIZED');
    expect((await admin.call('POST', `/people/${personId}/consent`)).body.code).toBe('ANONYMIZED');
    expect((await anonymize()).body.code).toBe('ANONYMIZED');

    const created = await operator.call('POST', '/people', {
      fullName: 'Pessoa Nova',
      cpf,
      type: 'VISITOR',
    });
    expect(created.status).toBe(201);
  });
});
