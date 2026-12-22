import { faceEnrollSchema, faceIdentifySchema, idParamSchema } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import { requireRole } from '../lib/auth';
import type { Db } from '../lib/db';
import { AppError } from '../lib/errors';
import { deleteFace, enrollFace, identifyFace } from '../lib/faces';

export function faceRoutes(app: FastifyInstance, db: Db, key: Buffer): void {
  app.put('/people/:id/face', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const { samples } = faceEnrollSchema.parse(request.body);
    await enrollFace(db, key, request.user, id, samples);
    return reply.code(204).send();
  });

  app.delete(
    '/people/:id/face',
    { onRequest: requireRole('ADMIN', 'MANAGER') },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const deleted = await db.$transaction((tx) => deleteFace(tx, request.user.id, id));
      if (!deleted) throw new AppError(404, 'NOT_FOUND', 'Não há biometria cadastrada.');
      return reply.code(204).send();
    },
  );

  // O limite dificulta descobrir, por tentativa e erro, uma assinatura que seja aceita
  app.post(
    '/faces/identify',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request) => {
      const { vector } = faceIdentifySchema.parse(request.body);
      return identifyFace(db, key, request.user, vector);
    },
  );
}
