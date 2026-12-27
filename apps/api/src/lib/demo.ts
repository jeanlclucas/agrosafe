import { randomBytes } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { createBaseExamples, createMovementExamples } from '../../prisma/examples';
import { hashPassword } from './auth';
import type { Db } from './db';
import { AppError } from './errors';

/** O que um visitante pode gravar. O resto é só leitura, para ninguém deixar dados reais aqui. */
const WRITABLE = ['/api/access/entries', '/api/access/exits', '/api/people/lookup'];

export async function restrictDemo({ method, routeOptions }: FastifyRequest): Promise<void> {
  if (['GET', 'HEAD'].includes(method) || WRITABLE.includes(routeOptions.url ?? '')) return;
  throw new AppError(403, 'DEMO_READ_ONLY', 'Esta ação fica desligada na demonstração.');
}

const HIDDEN_TEXT = 'Texto não guardado na demonstração.';

/** Descarta o texto livre de um visitante, que os outros veriam no histórico ou na auditoria. */
export function hideJustification(input?: { justification: string }): void {
  if (input) input.justification = HIDDEN_TEXT;
}

/** Apaga tudo e recria os exemplos. Recusa um banco que não seja só de demonstração. */
export async function resetDemo(db: Db): Promise<void> {
  const [otherUsers, consents, faces] = await Promise.all([
    db.user.count({ where: { NOT: { email: { endsWith: '@agrosafe.example' } } } }),
    db.lgpdConsent.count(),
    db.faceTemplate.count(),
  ]);
  if (otherUsers || consents || faces) {
    throw new Error(
      'DEMO_MODE apaga o banco a cada início, e este tem dados que não são de exemplo',
    );
  }

  await db.$executeRaw`TRUNCATE "User", "Company", "Farm", "Person", "Vehicle" CASCADE`;
  // Ninguém entra com senha na demonstração, então ela é sorteada e descartada
  await createBaseExamples(db, await hashPassword(randomBytes(32).toString('hex')));
  await createMovementExamples(db);
}
