import {
  DECISION_LABEL,
  maskCpf,
  attemptFilterSchema,
  attemptQuerySchema,
  entrySchema,
  exitSchema,
  insideQuerySchema,
  pageQuerySchema,
  situationQuerySchema,
} from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import type { z } from 'zod';
import type { Prisma } from '../generated/prisma/client';
import { attemptInclude, registerEntry, registerExit } from '../lib/access';
import { audit, changedFields } from '../lib/audit';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { toCsv, type CsvColumn } from '../lib/csv';
import { hideJustification } from '../lib/demo';
import { AppError } from '../lib/errors';
import { contains, paginate } from '../lib/list';

const historyInclude = {
  ...attemptInclude,
  stays: { where: { personId: { not: null } }, select: { leftAt: true } },
} satisfies Prisma.AccessAttemptInclude;

const exportInclude = {
  ...historyInclude,
  person: { select: { fullName: true, cpf: true } },
} satisfies Prisma.AccessAttemptInclude;

type ExportRow = Prisma.AccessAttemptGetPayload<{ include: typeof exportInclude }>;

/** Mais do que isto numa planilha é sinal de que falta um filtro. */
const EXPORT_LIMIT = 10_000;

const formatDate = (date: Date | null | undefined) =>
  date?.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) ?? '';

const exportColumns: CsvColumn<ExportRow>[] = [
  ['Data e hora', (row) => formatDate(row.attemptedAt)],
  ['Granja', (row) => row.farm.name],
  ['Pessoa', (row) => row.person.fullName],
  ['CPF', (row) => row.person.cpf && maskCpf(row.person.cpf)],
  ['Veículo', (row) => row.vehicle?.plate],
  ['Resultado', (row) => DECISION_LABEL[row.decision]],
  ['Identificação', (row) => (row.faceCheck ? 'Rosto' : 'Manual')],
  ['Saída', (row) => formatDate(row.stays[0]?.leftAt)],
  ['Justificativa', (row) => row.justification],
  ['Operador', (row) => row.operator.name],
];

function historyWhere({
  q,
  from,
  to,
  ...filters
}: z.output<typeof attemptFilterSchema>): Prisma.AccessAttemptWhereInput {
  return {
    ...filters,
    attemptedAt: { gte: from, lte: to },
    ...(q && {
      OR: [{ person: { fullName: contains(q) } }, { vehicle: { plate: contains(q) } }],
    }),
  };
}

export function accessRoutes(app: FastifyInstance, db: Db, isDemo: boolean): void {
  // Um bloqueio também responde 201: a tentativa foi registrada, e `decision` diz o resultado
  app.post('/access/entries', async (request, reply) => {
    const input = entrySchema.parse(request.body);
    if (isDemo) hideJustification(input.override);
    const attempt = await registerEntry(db, request.user, input);
    return reply.code(201).send(attempt);
  });

  app.post('/access/exits', async (request) => {
    const input = exitSchema.parse(request.body);
    if (isDemo) hideJustification(input.correction);
    return registerExit(db, request.user, input);
  });

  /** Onde a pessoa e o veículo estão agora, para a portaria oferecer entrada ou saída. */
  app.get('/access/situation', async (request) => {
    const { personId, vehicleId } = situationQuerySchema.parse(request.query);
    const openStay = (where: Prisma.StayWhereInput) =>
      db.stay.findFirst({
        where: { ...where, leftAt: null },
        select: { enteredAt: true, farm: { select: { id: true, name: true } } },
      });
    const [person, vehicle] = await Promise.all([
      openStay({ personId }),
      vehicleId ? openStay({ vehicleId }) : null,
    ]);
    return { person, vehicle };
  });

  /** Quem e o que está dentro agora. */
  app.get('/access/inside', async (request) => {
    const { farmId, ...page } = insideQuerySchema.parse(request.query);
    const where = { farmId, leftAt: null };
    const [items, total] = await db.$transaction([
      db.stay.findMany({
        where,
        orderBy: { enteredAt: 'desc' },
        select: {
          id: true,
          enteredAt: true,
          farm: { select: { id: true, name: true } },
          person: { select: { id: true, fullName: true, type: true } },
          vehicle: { select: { id: true, plate: true, model: true } },
        },
        ...paginate(page),
      }),
      db.stay.count({ where }),
    ]);
    return { items, total };
  });

  app.get('/access/attempts', async (request) => {
    const { page, pageSize, ...filters } = attemptQuerySchema.parse(request.query);
    const where = historyWhere(filters);
    const [items, total] = await db.$transaction([
      db.accessAttempt.findMany({
        where,
        orderBy: { attemptedAt: 'desc' },
        include: historyInclude,
        ...paginate({ page, pageSize }),
      }),
      db.accessAttempt.count({ where }),
    ]);
    return { items, total };
  });

  // Exportar tira dados pessoais do sistema, por isso é restrito e fica na auditoria
  app.get(
    '/access/attempts/export',
    { onRequest: requireRole('ADMIN', 'MANAGER') },
    async (request, reply) => {
      const filters = attemptFilterSchema.parse(request.query);
      const rows = await db.accessAttempt.findMany({
        where: historyWhere(filters),
        orderBy: { attemptedAt: 'desc' },
        include: exportInclude,
        take: EXPORT_LIMIT + 1,
      });
      if (rows.length > EXPORT_LIMIT) {
        throw new AppError(422, 'TOO_MANY_ROWS', 'São registros demais. Escolha um período menor.');
      }
      await db.$transaction((tx) =>
        audit(tx, request.user.id, 'EXPORT', 'AccessAttempt', null, {
          ...changedFields(filters),
          rows: rows.length,
        }),
      );
      return reply
        .type('text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="historico-de-acessos.csv"')
        .send(toCsv(rows, exportColumns));
    },
  );

  app.get('/audit', { onRequest: requireRole('ADMIN') }, async (request) => {
    const page = pageQuerySchema.parse(request.query);
    const [items, total] = await db.$transaction([
      db.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
        ...paginate(page),
      }),
      db.auditLog.count(),
    ]);
    return { items, total };
  });
}
