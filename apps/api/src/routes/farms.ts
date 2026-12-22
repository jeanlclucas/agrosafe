import { farmPatchSchema, farmSchema, idParamSchema, listQuerySchema } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import { audit, changedFields } from '../lib/audit';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { contains, paginate } from '../lib/list';

export function farmRoutes(app: FastifyInstance, db: Db): void {
  app.get('/farms', async (request) => {
    const { q, active, ...page } = listQuerySchema.parse(request.query);
    const where = { active, ...(q && { OR: [{ name: contains(q) }, { code: contains(q) }] }) };
    const [items, total] = await db.$transaction([
      db.farm.findMany({ where, orderBy: { name: 'asc' }, ...paginate(page) }),
      db.farm.count({ where }),
    ]);
    return { items, total };
  });

  app.get('/farms/:id', async (request) =>
    db.farm.findUniqueOrThrow({ where: idParamSchema.parse(request.params) }),
  );

  app.post('/farms', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request, reply) => {
    const data = farmSchema.parse(request.body);
    const farm = await db.$transaction(async (tx) => {
      const created = await tx.farm.create({ data });
      await audit(tx, request.user.id, 'CREATE', 'Farm', created.id);
      return created;
    });
    return reply.code(201).send(farm);
  });

  app.patch('/farms/:id', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const data = farmPatchSchema.parse(request.body);
    return db.$transaction(async (tx) => {
      const updated = await tx.farm.update({ where: { id }, data });
      await audit(tx, request.user.id, 'UPDATE', 'Farm', id, {
        ...changedFields(data),
        ...(data.downtimeHours !== undefined && { downtimeHours: data.downtimeHours }),
      });
      return updated;
    });
  });
}
