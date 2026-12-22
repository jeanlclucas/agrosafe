import { idParamSchema, listQuerySchema, userPatchSchema, userSchema } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import { audit, changedFields } from '../lib/audit';
import { hashPassword, requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { AppError } from '../lib/errors';
import { contains, paginate } from '../lib/list';

const publicFields = { id: true, name: true, email: true, role: true, active: true } as const;

export function userRoutes(app: FastifyInstance, db: Db): void {
  const adminOnly = { onRequest: requireRole('ADMIN') };

  app.get('/users', adminOnly, async (request) => {
    const { q, active, ...page } = listQuerySchema.parse(request.query);
    const where = { active, ...(q && { OR: [{ name: contains(q) }, { email: contains(q) }] }) };
    const [items, total] = await db.$transaction([
      db.user.findMany({
        where,
        select: publicFields,
        orderBy: { name: 'asc' },
        ...paginate(page),
      }),
      db.user.count({ where }),
    ]);
    return { items, total };
  });

  app.post('/users', adminOnly, async (request, reply) => {
    const { password, ...data } = userSchema.parse(request.body);
    const passwordHash = await hashPassword(password);
    const user = await db.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { ...data, passwordHash },
        select: publicFields,
      });
      await audit(tx, request.user.id, 'CREATE', 'User', created.id);
      return created;
    });
    return reply.code(201).send(user);
  });

  app.patch('/users/:id', adminOnly, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const patch = userPatchSchema.parse(request.body);
    const { password, ...data } = patch;

    // Impede que o sistema fique sem nenhum administrador
    if (id === request.user.id && (data.active === false || (data.role && data.role !== 'ADMIN'))) {
      throw new AppError(409, 'OWN_ACCOUNT', 'Peça a outro administrador para fazer essa mudança.');
    }

    const passwordHash = password && (await hashPassword(password));
    return db.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { ...data, ...(passwordHash && { passwordHash }) },
        select: publicFields,
      });
      // Senha trocada ou conta desativada derruba as sessões abertas
      if (passwordHash || data.active === false) {
        await tx.session.deleteMany({ where: { userId: id } });
      }
      await audit(tx, request.user.id, 'UPDATE', 'User', id, changedFields(patch));
      return updated;
    });
  });
}
