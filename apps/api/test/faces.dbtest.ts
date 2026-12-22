import { FACE_VECTOR_LENGTH } from '@agrosafe/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type App, clientFor, createApp, createFarm, createPerson, db } from './helpers';

type Client = Awaited<ReturnType<typeof clientFor>>;

let app: App;
let operator: Client;
let manager: Client;

beforeAll(async () => {
  app = await createApp();
  [operator, manager] = await Promise.all([clientFor(app, 'OPERATOR'), clientFor(app, 'MANAGER')]);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const normalize = (vector: number[]) => {
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
};
/** Um rosto fictício. Duas direções sorteadas em 128 dimensões quase nunca se parecem. */
const newFace = () =>
  normalize(Array.from({ length: FACE_VECTOR_LENGTH }, () => Math.random() - 0.5));
/** Outra captura do mesmo rosto, com pequenas diferenças. */
const capture = (face: number[]) =>
  normalize(face.map((value) => value + (Math.random() - 0.5) * 0.08));
const captures = (face: number[]) => [capture(face), capture(face), capture(face)];

const enroll = (personId: string, face: number[], client = operator) =>
  client.call('PUT', `/people/${personId}/face`, { samples: captures(face) });
const identify = (face: number[], client = operator) =>
  client.call('POST', '/faces/identify', { vector: capture(face) });

async function enrolledPerson() {
  const person = await createPerson();
  const face = newFace();
  await operator.call('POST', `/people/${person.id}/consent`);
  expect((await enroll(person.id, face)).status).toBe(204);
  return { id: person.id, face };
}

describe('cadastro do rosto', () => {
  it('exige consentimento', async () => {
    const person = await createPerson();
    const response = await enroll(person.id, newFace());
    expect(response).toMatchObject({ status: 409, body: { code: 'CONSENT_REQUIRED' } });
  });

  it('guarda a assinatura criptografada', async () => {
    const { id, face } = await enrolledPerson();
    const { samples } = await db.faceTemplate.findUniqueOrThrow({ where: { personId: id } });
    const floats = Buffer.from(Float32Array.from(face).buffer);
    expect(Buffer.from(samples).includes(floats.subarray(0, 3))).toBe(false);
    expect(samples.length).toBe(12 + 16 + 3 * FACE_VECTOR_LENGTH * 4);
  });

  it('só gestor ou administrador troca um rosto já cadastrado', async () => {
    const { id } = await enrolledPerson();
    const newOne = newFace();
    expect((await enroll(id, newOne)).status).toBe(403);
    expect((await enroll(id, newOne, manager)).status).toBe(204);
    expect((await identify(newOne)).body.person.id).toBe(id);
  });

  it('recusa um rosto que já é de outra pessoa', async () => {
    const { face } = await enrolledPerson();
    const other = await createPerson();
    await operator.call('POST', `/people/${other.id}/consent`);
    expect(await enroll(other.id, face)).toMatchObject({
      status: 409,
      body: { code: 'FACE_IN_USE' },
    });
  });

  it('recusa capturas de pessoas diferentes e assinaturas malformadas', async () => {
    const person = await createPerson();
    await operator.call('POST', `/people/${person.id}/consent`);
    const send = (samples: number[][]) =>
      operator.call('PUT', `/people/${person.id}/face`, { samples });
    const face = newFace();
    expect((await send([capture(face), capture(face), newFace()])).status).toBe(422);
    expect((await send([face, face])).status).toBe(400);
    expect((await send([face, face, face.map((value) => value * 2)])).status).toBe(400);
  });

  it('apaga a biometria quando o consentimento é revogado', async () => {
    const { id, face } = await enrolledPerson();
    expect((await operator.call('DELETE', `/people/${id}/consent`)).status).toBe(204);
    expect(await db.faceTemplate.count({ where: { personId: id } })).toBe(0);
    expect((await identify(face)).body.result).toBe('NO_MATCH');
  });
});

describe('identificação', () => {
  it('reconhece a pessoa certa e não reconhece quem não tem cadastro', async () => {
    const { id, face } = await enrolledPerson();
    await enrolledPerson();
    expect((await identify(face)).body).toMatchObject({ result: 'MATCH', person: { id } });
    expect((await identify(newFace())).body).toMatchObject({ result: 'NO_MATCH', person: null });
  });

  it('ignora cadastros inativos', async () => {
    const { id, face } = await enrolledPerson();
    await manager.call('PATCH', `/people/${id}`, { active: false });
    expect((await identify(face)).body.result).toBe('NO_MATCH');
  });

  it('exige login', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/faces/identify', payload: {} });
    expect(response.statusCode).toBe(401);
  });
});

describe('entrada pelo rosto', () => {
  it('vale uma vez, para a pessoa reconhecida e o mesmo operador', async () => {
    const [farm, { id: personId, face }, other] = await Promise.all([
      createFarm(),
      enrolledPerson(),
      createPerson(),
    ]);
    const { checkId: faceCheckId } = (await identify(face)).body;
    const enter = (payload: object, client = operator) =>
      client.call('POST', '/access/entries', { farmId: farm.id, faceCheckId, ...payload });

    expect((await enter({ personId: other.id })).body.code).toBe('FACE_CHECK_INVALID');
    expect((await enter({ personId }, manager)).body.code).toBe('FACE_CHECK_INVALID');

    const entry = await enter({ personId });
    expect(entry.status).toBe(201);
    expect(entry.body.faceCheck.similarity).toBeGreaterThan(0.5);

    await operator.call('POST', '/access/exits', { farmId: farm.id, personId });
    expect((await enter({ personId })).body.code).toBe('FACE_CHECK_INVALID');
  });

  it('expira depois de alguns minutos', async () => {
    const [farm, { id: personId, face }] = await Promise.all([createFarm(), enrolledPerson()]);
    const { checkId } = (await identify(face)).body;
    await db.faceCheck.update({
      where: { id: checkId },
      data: { createdAt: new Date(Date.now() - 6 * 60_000) },
    });
    const payload = { farmId: farm.id, personId, faceCheckId: checkId };
    const response = await operator.call('POST', '/access/entries', payload);
    expect(response.body.code).toBe('FACE_CHECK_INVALID');
  });
});
