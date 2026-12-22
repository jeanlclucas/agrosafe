import {
  CONSENT_VERSION,
  idParamSchema,
  listQuerySchema,
  maskCpf,
  personLookupSchema,
  personPatchSchema,
  personSchema,
} from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import type { Person } from '../generated/prisma/client';
import { audit, changedFields } from '../lib/audit';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { AppError } from '../lib/errors';
import { deleteFace } from '../lib/faces';
import { contains, paginate } from '../lib/list';
import { anonymizePerson, assertNotAnonymized } from '../lib/people';

// O CPF completo só sai na consulta individual feita por administrador ou gestor
const withMaskedCpf = <T extends Person>(person: T): T => ({
  ...person,
  cpf: person.cpf && maskCpf(person.cpf),
});

const personDetails = {
  consents: { where: { revokedAt: null }, select: { id: true, version: true, acceptedAt: true } },
  face: { select: { createdAt: true } },
};

export function peopleRoutes(app: FastifyInstance, db: Db): void {
  app.get('/people', async (request) => {
    const { q, active, ...page } = listQuerySchema.parse(request.query);
    const where = { active, ...(q && { fullName: contains(q) }) };
    const [items, total] = await db.$transaction([
      db.person.findMany({
        where,
        orderBy: { fullName: 'asc' },
        include: {
          company: { select: { name: true } },
          homeFarm: { select: { name: true } },
          face: { select: { createdAt: true } },
        },
        ...paginate(page),
      }),
      db.person.count({ where }),
    ]);
    return { items: items.map(withMaskedCpf), total };
  });

  // POST para o CPF ir no corpo: endereços ficam gravados em logs e no histórico do navegador
  app.post('/people/lookup', async (request) => {
    const where = personLookupSchema.parse(request.body);
    return withMaskedCpf(await db.person.findUniqueOrThrow({ where, include: personDetails }));
  });

  app.get('/people/:id', async (request) => {
    const where = idParamSchema.parse(request.params);
    const person = await db.person.findUniqueOrThrow({ where, include: personDetails });
    return request.user.role === 'OPERATOR' ? withMaskedCpf(person) : person;
  });

  app.post('/people', async (request, reply) => {
    const data = personSchema.parse(request.body);
    const person = await db.$transaction(async (tx) => {
      const created = await tx.person.create({ data });
      await audit(tx, request.user.id, 'CREATE', 'Person', created.id);
      return created;
    });
    return reply.code(201).send(withMaskedCpf(person));
  });

  app.patch('/people/:id', { onRequest: requireRole('ADMIN', 'MANAGER') }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const data = personPatchSchema.parse(request.body);
    return db.$transaction(async (tx) => {
      await assertNotAnonymized(tx, id);
      const updated = await tx.person.update({ where: { id }, data });
      await audit(tx, request.user.id, 'UPDATE', 'Person', id, changedFields(data));
      return withMaskedCpf(updated);
    });
  });

  app.post('/people/:id/consent', async (request, reply) => {
    const { id: personId } = idParamSchema.parse(request.params);
    const consent = await db.$transaction(async (tx) => {
      await assertNotAnonymized(tx, personId);
      const created = await tx.lgpdConsent.create({
        data: { personId, recordedById: request.user.id, version: CONSENT_VERSION },
      });
      await audit(tx, request.user.id, 'CREATE', 'LgpdConsent', created.id);
      return created;
    });
    return reply.code(201).send(consent);
  });

  app.delete('/people/:id/consent', async (request, reply) => {
    const { id: personId } = idParamSchema.parse(request.params);
    await db.$transaction(async (tx) => {
      const revoked = await tx.lgpdConsent.updateManyAndReturn({
        where: { personId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (!revoked[0]) throw new AppError(404, 'NOT_FOUND', 'Não há consentimento ativo.');
      await audit(tx, request.user.id, 'REVOKE', 'LgpdConsent', revoked[0].id);
      // Sem consentimento, a biometria não pode continuar guardada
      await deleteFace(tx, request.user.id, personId);
    });
    return reply.code(204).send();
  });

  app.post('/people/:id/anonymize', { onRequest: requireRole('ADMIN') }, async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    await anonymizePerson(db, request.user.id, id);
    return reply.code(204).send();
  });
}
