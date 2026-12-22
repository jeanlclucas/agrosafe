import {
  vehiclePatchSchema,
  vehicleSchema,
  idParamSchema,
  listQuerySchema,
} from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import { audit, changedFields } from '../lib/audit';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { contains, paginate } from '../lib/list';

export function vehicleRoutes(app: FastifyInstance, db: Db): void {
  app.get('/vehicles', async (request) => {
    const { q, active, ...page } = listQuerySchema.parse(request.query);
    const where = { active, ...(q && { OR: [{ plate: contains(q) }, { model: contains(q) }] }) };
    const [items, total] = await db.$transaction([
      db.vehicle.findMany({
        where,
        orderBy: { plate: 'asc' },
        include: { company: { select: { name: true } } },
        ...paginate(page),
      }),
      db.vehicle.count({ where }),
    ]);
    return { items, total };
  });

  app.get('/vehicles/:id', async (request) =>
    db.vehicle.findUniqueOrThrow({ where: idParamSchema.parse(request.params) }),
  );

  app.post('/vehicles', async (request, reply) => {
    const data = vehicleSchema.parse(request.body);
    const vehicle = await db.$transaction(async (tx) => {
      const created = await tx.vehicle.create({ data });
      await audit(tx, request.user.id, 'CREATE', 'Vehicle', created.id);
      return created;
    });
    return reply.code(201).send(vehicle);
  });

  app.patch('/vehicles/:id', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const data = vehiclePatchSchema.parse(request.body);
    return db.$transaction(async (tx) => {
      const updated = await tx.vehicle.update({ where: { id }, data });
      await audit(tx, request.user.id, 'UPDATE', 'Vehicle', id, changedFields(data));
      return updated;
    });
  });
}
