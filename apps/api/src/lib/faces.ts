import { compareVectors, isSamePerson, pickMatch } from '@agrosafe/shared';
import type { FaceCheckResult } from '@agrosafe/shared';
import { audit } from './audit';
import type { CurrentUser } from './auth';
import { assertRole } from './auth';
import type { Db, Tx } from './db';
import { AppError } from './errors';
import { decryptVectors, encryptVectors } from './face-crypto';

/** Muda junto com o modelo do navegador: assinaturas antigas deixam de ser comparadas. */
const FACE_MODEL = 'sface_2021dec';

const activeConsent = { consents: { some: { revokedAt: null } } };

/** Compara com todos os rostos cadastrados de pessoas ativas e com consentimento. */
async function findMatch(db: Db | Tx, key: Buffer, vector: number[], exceptPersonId?: string) {
  const faces = await db.faceTemplate.findMany({
    where: {
      model: FACE_MODEL,
      personId: { not: exceptPersonId },
      person: { active: true, ...activeConsent },
    },
    select: { personId: true, samples: true },
  });
  return pickMatch(
    faces.map(({ personId, samples }) => ({
      personId,
      similarity: Math.max(
        ...decryptVectors(key, personId, samples).map((sample) => compareVectors(vector, sample)),
      ),
    })),
  );
}

export async function enrollFace(
  db: Db,
  key: Buffer,
  user: CurrentUser,
  personId: string,
  samples: number[][],
): Promise<void> {
  await db.$transaction(async (tx) => {
    // Trava o cadastro para que o consentimento não seja revogado no meio da gravação
    await tx.$queryRaw`SELECT 1 FROM "Person" WHERE id = ${personId}::uuid FOR UPDATE`;
    const person = await tx.person.findUniqueOrThrow({
      where: { id: personId },
      include: { consents: { where: { revokedAt: null } }, face: { select: { personId: true } } },
    });
    if (!person.active) throw new AppError(409, 'INACTIVE', 'Este cadastro está inativo.');
    if (!person.consents.length) {
      throw new AppError(409, 'CONSENT_REQUIRED', 'Registre o consentimento antes da biometria.');
    }
    // Trocar o rosto de um cadastro permitiria que alguém se passasse por outra pessoa
    if (person.face) assertRole(user, 'ADMIN', 'MANAGER');

    const [first, ...others] = samples;
    if (!first || others.some((sample) => !isSamePerson(first, sample))) {
      throw new AppError(422, 'INCONSISTENT_SAMPLES', 'As capturas não combinam. Tente de novo.');
    }
    for (const sample of samples) {
      const match = await findMatch(tx, key, sample, personId);
      if (match.result !== 'NO_MATCH') {
        throw new AppError(409, 'FACE_IN_USE', 'Este rosto já pertence a outro cadastro.');
      }
    }

    const data = {
      recordedById: user.id,
      model: FACE_MODEL,
      samples: encryptVectors(key, personId, samples),
      createdAt: new Date(),
    };
    await tx.faceTemplate.upsert({
      where: { personId },
      create: { personId, ...data },
      update: data,
    });
    await audit(tx, user.id, person.face ? 'UPDATE' : 'CREATE', 'FaceTemplate', personId);
  });
}

/** Apaga a biometria, se houver. Devolve se algo foi apagado. */
export async function deleteFace(tx: Tx, userId: string, personId: string): Promise<boolean> {
  const { count } = await tx.faceTemplate.deleteMany({ where: { personId } });
  if (count) await audit(tx, userId, 'DELETE', 'FaceTemplate', personId);
  return count > 0;
}

export async function identifyFace(
  db: Db,
  key: Buffer,
  user: CurrentUser,
  vector: number[],
): Promise<FaceCheckResult> {
  const match = await findMatch(db, key, vector);
  const found = match.result === 'MATCH' ? match : undefined;
  const check = await db.faceCheck.create({
    data: { operatorId: user.id, personId: found?.personId, similarity: found?.similarity },
    include: { person: { select: { id: true, fullName: true, type: true } } },
  });
  return { result: match.result, checkId: check.id, person: check.person };
}
