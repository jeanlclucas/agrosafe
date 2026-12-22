import { audit } from './audit';
import type { Db, Tx } from './db';
import { AppError } from './errors';
import { deleteFace } from './faces';

const HOUR_MS = 3_600_000;

/** Trava o cadastro e recusa mudanças em quem já teve os dados apagados. */
export async function assertNotAnonymized(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "Person" WHERE id = ${id}::uuid FOR UPDATE`;
  const { anonymizedAt } = await tx.person.findUniqueOrThrow({ where: { id } });
  if (anonymizedAt) {
    throw new AppError(409, 'ANONYMIZED', 'Os dados desta pessoa já foram apagados.');
  }
}

/**
 * Apaga o que identifica a pessoa e mantém as visitas, que servem para rastrear doenças.
 * Quem ainda cumpre vazio não pode ser apagado: bastaria um cadastro novo para escapar do prazo.
 */
export async function anonymizePerson(db: Db, userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await assertNotAnonymized(tx, id);
    const { active } = await tx.person.findUniqueOrThrow({ where: { id } });
    if (active) throw new AppError(409, 'STILL_ACTIVE', 'Desative o cadastro antes.');

    const isInside = await tx.stay.count({ where: { personId: id, leftAt: null } });
    if (isInside) {
      throw new AppError(409, 'STILL_INSIDE', 'Registre a saída desta pessoa antes.');
    }
    const longest = await tx.farm.aggregate({
      where: { active: true },
      _max: { downtimeHours: true },
    });
    const downtimeStart = new Date(Date.now() - (longest._max.downtimeHours ?? 0) * HOUR_MS);
    const inDowntime = await tx.stay.count({
      where: { personId: id, leftAt: { gt: downtimeStart } },
    });
    if (inDowntime) {
      throw new AppError(
        409,
        'IN_DOWNTIME',
        'Esta pessoa ainda pode estar em vazio sanitário. Espere o maior prazo entre as granjas.',
      );
    }

    await deleteFace(tx, userId, id);
    await tx.lgpdConsent.updateMany({
      where: { personId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.faceCheck.updateMany({
      where: { personId: id },
      data: { personId: null, similarity: null },
    });
    await tx.person.update({
      where: { id },
      data: {
        fullName: 'Pessoa removida',
        cpf: null,
        jobTitle: null,
        phone: null,
        companyId: null,
        homeFarmId: null,
        anonymizedAt: new Date(),
      },
    });
    await audit(tx, userId, 'ANONYMIZE', 'Person', id);
  });
}
