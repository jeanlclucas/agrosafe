import type { Prisma } from '../generated/prisma/client';
import type { Tx } from './db';

type Entity =
  | 'User'
  | 'Company'
  | 'Farm'
  | 'Person'
  | 'Vehicle'
  | 'LgpdConsent'
  | 'FaceTemplate'
  | 'AccessAttempt'
  | 'Stay';
type Action =
  'CREATE' | 'UPDATE' | 'DELETE' | 'REVOKE' | 'OVERRIDE' | 'CORRECT_EXIT' | 'EXPORT' | 'ANONYMIZE';

/** Use na mesma transação da mudança: ou as duas gravam, ou nenhuma. */
export async function audit(
  tx: Tx,
  userId: string,
  action: Action,
  entity: Entity,
  entityId: string | null,
  details?: Prisma.InputJsonObject,
): Promise<void> {
  await tx.auditLog.create({ data: { userId, action, entity, entityId, details } });
}

/** Registra quais campos mudaram, sem copiar dados pessoais ou senhas para o log. */
export const changedFields = (patch: object) => ({ fields: Object.keys(patch) });
