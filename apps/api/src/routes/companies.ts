import {
  companyPatchSchema,
  companySchema,
  idParamSchema,
  listQuerySchema,
} from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import { audit, changedFields } from '../lib/audit';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { contains, paginate } from '../lib/list';

export function companyRoutes(app: FastifyInstance, db: Db): void {
  app.get('/companies', async (request) => {
    const { q, active, ...page } = listQuerySchema.parse(request.query);
    const where = { active, ...(q && { OR: [{ name: contains(q) }, { cnpj: contains(q) }] }) };
    const [items, total] = await db.$transaction([
      db.company.findMany({ where, orderBy: { name: 'asc' }, ...paginate(page) }),
      db.company.count({ where }),
    ]);
    return { items, total };
  });

  app.get('/companies/:id', async (request) =>
    db.company.findUniqueOrThrow({ where: idParamSchema.parse(request.params) }),
  );

  app.post('/companies', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request, reply) => {
    const data = companySchema.parse(request.body);
    const company = await db.$transaction(async (tx) => {
      const created = await tx.company.create({ data });
      await audit(tx, request.user.id, 'CREATE', 'Company', created.id);
      return created;
    });
    return reply.code(201).send(company);
  });

  app.patch('/companies/:id', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const data = companyPatchSchema.parse(request.body);
    return db.$transaction(async (tx) => {
      const updated = await tx.company.update({ where: { id }, data });
      await audit(tx, request.user.id, 'UPDATE', 'Company', id, changedFields(data));
      return updated;
    });
  });
}
