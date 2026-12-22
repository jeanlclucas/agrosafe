import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client';

/** Erro esperado, cuja mensagem pode ser mostrada a quem usa o sistema. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return new AppError(409, 'ALREADY_EXISTS', 'Já existe um registro com esses dados.');
    }
    if (error.code === 'P2003') {
      return new AppError(400, 'INVALID_REFERENCE', 'Um dos registros informados não existe.');
    }
    if (error.code === 'P2025') {
      return new AppError(404, 'NOT_FOUND', 'Registro não encontrado.');
    }
  }
  return undefined;
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ code: 'NOT_FOUND', message: 'Endereço não encontrado.' }),
  );

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        code: 'INVALID_DATA',
        message: 'Confira os dados informados.',
        issues: error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      });
    }

    const known = toAppError(error);
    if (known) {
      return reply.code(known.statusCode).send({ code: known.code, message: known.message });
    }

    // Erros do próprio Fastify, como JSON malformado ou excesso de requisições
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) {
      return reply
        .code(429)
        .send({ code: 'TOO_MANY_REQUESTS', message: 'Muitas tentativas. Aguarde um minuto.' });
    }
    if (status >= 400 && status < 500) {
      return reply.code(status).send({ code: 'BAD_REQUEST', message: 'Requisição inválida.' });
    }

    // Detalhes internos ficam só no log
    request.log.error(error);
    return reply
      .code(500)
      .send({ code: 'INTERNAL_ERROR', message: 'Erro interno. Tente de novo.' });
  });
}
