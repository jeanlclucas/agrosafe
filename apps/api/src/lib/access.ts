import { checkSanitaryDowntime, type entrySchema, type exitSchema } from '@agrosafe/shared';
import type { z } from 'zod';
import type { BlockSubject, Prisma } from '../generated/prisma/client';
import { audit } from './audit';
import { assertRole, type CurrentUser } from './auth';
import type { Db, Tx } from './db';
import { AppError } from './errors';

const attemptInclude = {
  farm: { select: { name: true } },
  person: { select: { fullName: true, type: true } },
  vehicle: { select: { plate: true } },
  operator: { select: { name: true } },
  faceCheck: { select: { similarity: true } },
  blocks: {
    select: {
      subject: true,
      reason: true,
      releaseAt: true,
      originFarm: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.AccessAttemptInclude;

type SubjectId = { personId: string } | { vehicleId: string };

/** Verifica o vazio de uma pessoa ou de um veículo com base nas permanências gravadas. */
async function findBlock(
  tx: Tx,
  subject: BlockSubject,
  subjectId: SubjectId,
  farm: { id: string; downtimeHours: number },
  now: Date,
) {
  const [open, lastElsewhere] = [
    await tx.stay.findFirst({ where: { ...subjectId, leftAt: null } }),
    await tx.stay.findFirst({
      where: { ...subjectId, farmId: { not: farm.id }, leftAt: { not: null } },
      orderBy: { leftAt: 'desc' },
    }),
  ];

  if (open?.farmId === farm.id) {
    const who = subject === 'PERSON' ? 'Esta pessoa' : 'Este veículo';
    throw new AppError(409, 'ALREADY_INSIDE', `${who} já consta dentro desta granja.`);
  }

  const check = checkSanitaryDowntime({
    stays: [open, lastElsewhere].filter((stay) => stay !== null),
    destinationFarmId: farm.id,
    requiredHours: farm.downtimeHours,
    now,
  });
  if (check.allowed) return [];

  const { reason, originFarmId } = check;
  const releaseAt = check.reason === 'DOWNTIME_ACTIVE' ? check.releaseAt : null;
  return [{ subject, reason, originFarmId, releaseAt }];
}

/** Tempo para o porteiro confirmar a entrada depois que o rosto foi reconhecido. */
const FACE_CHECK_MINUTES = 5;

/** Impede registrar como facial uma entrada que o servidor não reconheceu pelo rosto. */
async function assertFaceCheck(
  tx: Tx,
  id: string,
  personId: string,
  operatorId: string,
  now: Date,
): Promise<void> {
  const check = await tx.faceCheck.findFirst({
    where: {
      id,
      personId,
      operatorId,
      attempt: null,
      createdAt: { gte: new Date(now.getTime() - FACE_CHECK_MINUTES * 60_000) },
    },
  });
  if (!check) {
    throw new AppError(409, 'FACE_CHECK_INVALID', 'Identifique o rosto de novo.');
  }
}

export async function registerEntry(
  db: Db,
  user: CurrentUser,
  input: z.output<typeof entrySchema>,
) {
  const { farmId, personId, vehicleId, faceCheckId, override } = input;
  if (override) assertRole(user, 'MANAGER');

  return db.$transaction(async (tx) => {
    // Trava os cadastros: duas portarias não avaliam a mesma pessoa ou veículo ao mesmo tempo
    await tx.$queryRaw`SELECT 1 FROM "Person" WHERE id = ${personId}::uuid FOR UPDATE`;
    if (vehicleId) {
      await tx.$queryRaw`SELECT 1 FROM "Vehicle" WHERE id = ${vehicleId}::uuid FOR UPDATE`;
    }

    const farm = await tx.farm.findUniqueOrThrow({ where: { id: farmId } });
    const person = await tx.person.findUniqueOrThrow({ where: { id: personId } });
    const vehicle = vehicleId
      ? await tx.vehicle.findUniqueOrThrow({ where: { id: vehicleId } })
      : undefined;

    if (!farm.active || !person.active || vehicle?.active === false) {
      throw new AppError(409, 'INACTIVE', 'Granja, pessoa ou veículo com cadastro inativo.');
    }

    // Depois das travas, para não usar um horário anterior a uma saída recém-gravada
    const now = new Date();
    const blocks = [
      ...(await findBlock(tx, 'PERSON', { personId }, farm, now)),
      ...(vehicleId ? await findBlock(tx, 'VEHICLE', { vehicleId }, farm, now) : []),
    ];

    if (faceCheckId) await assertFaceCheck(tx, faceCheckId, personId, user.id, now);

    // Sem a saída anterior não há prazo a dispensar: ela precisa ser corrigida primeiro
    const canOverride = blocks.every(({ reason }) => reason === 'DOWNTIME_ACTIVE');
    const decision =
      blocks.length === 0 ? 'ALLOWED' : override && canOverride ? 'OVERRIDDEN' : 'BLOCKED';

    const attempt = await tx.accessAttempt.create({
      data: {
        farmId,
        personId,
        vehicleId,
        operatorId: user.id,
        decision,
        justification: decision === 'OVERRIDDEN' ? override?.justification : null,
        attemptedAt: now,
        faceCheckId,
        blocks: { createMany: { data: blocks } },
      },
      include: attemptInclude,
    });

    if (decision !== 'BLOCKED') {
      const stay = { attemptId: attempt.id, farmId, enteredAt: now };
      await tx.stay.createMany({
        data: [{ ...stay, personId }, ...(vehicleId ? [{ ...stay, vehicleId }] : [])],
      });
    }
    if (decision === 'OVERRIDDEN') {
      await audit(tx, user.id, 'OVERRIDE', 'AccessAttempt', attempt.id);
    }
    return attempt;
  });
}

export async function registerExit(db: Db, user: CurrentUser, input: z.output<typeof exitSchema>) {
  const { farmId, personId, vehicleId, correction } = input;
  if (correction) assertRole(user, 'MANAGER');

  return db.$transaction(async (tx) => {
    const now = new Date();
    const leftAt = correction?.leftAt ?? now;
    if (leftAt > now) {
      throw new AppError(400, 'INVALID_EXIT_TIME', 'A saída não pode estar no futuro.');
    }

    const close = async (subjectId: SubjectId, notInside: string) => {
      const stay = await tx.stay.findFirst({ where: { ...subjectId, farmId, leftAt: null } });
      if (!stay) throw new AppError(409, 'NOT_INSIDE', notInside);
      if (leftAt < stay.enteredAt) {
        throw new AppError(400, 'INVALID_EXIT_TIME', 'A saída não pode ser anterior à entrada.');
      }
      // O filtro por leftAt impede que duas saídas simultâneas gravem uma sobre a outra
      const { count } = await tx.stay.updateMany({
        where: { id: stay.id, leftAt: null },
        data: { leftAt, exitedById: user.id },
      });
      if (count === 0) throw new AppError(409, 'NOT_INSIDE', notInside);

      if (correction) {
        await audit(tx, user.id, 'CORRECT_EXIT', 'Stay', stay.id, {
          leftAt: leftAt.toISOString(),
          justification: correction.justification,
        });
      }
    };

    await close({ personId }, 'Esta pessoa não consta dentro desta granja.');
    if (vehicleId) await close({ vehicleId }, 'Este veículo não consta dentro desta granja.');
    return { leftAt };
  });
}

export { attemptInclude };
