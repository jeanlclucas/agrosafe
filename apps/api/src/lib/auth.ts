import { createHash, randomBytes } from 'node:crypto';
import type { Role } from '@agrosafe/shared';
import { hash, verify } from '@node-rs/argon2';
import type { FastifyRequest } from 'fastify';
import type { Db } from './db';
import { AppError } from './errors';

export const SESSION_COOKIE = 'agrosafe_session';
/** Um turno de trabalho. */
export const SESSION_SECONDS = 12 * 60 * 60;

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: CurrentUser;
  }
}

// O padrão da biblioteca é Argon2id com os parâmetros recomendados pela OWASP
export const hashPassword = (password: string) => hash(password);

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// Comparar com um hash qualquer iguala o tempo de resposta e não revela quais e-mails existem
const decoyHash = hashPassword(randomBytes(16).toString('hex'));

export async function login(db: Db, email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  const matches = await verify(user?.passwordHash ?? (await decoyHash), password);
  if (!user || !matches || !user.active) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.');
  }
  return openSession(db, user);
}

/** Entrada sem senha, usada só no site de demonstração. */
export async function loginDemo(db: Db, role: Role) {
  const user = await db.user.findFirst({ where: { role, active: true } });
  if (!user) throw new AppError(503, 'DEMO_NOT_READY', 'A demonstração está sendo preparada.');
  return openSession(db, user);
}

async function openSession(db: Db, user: CurrentUser) {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  await db.$transaction([
    db.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: now } } }),
    db.session.create({
      data: {
        tokenHash: hashToken(token),
        userId: user.id,
        expiresAt: new Date(now.getTime() + SESSION_SECONDS * 1000),
      },
    }),
  ]);
  return { token, user: toCurrentUser(user) };
}

export async function logout(db: Db, token: string | undefined): Promise<void> {
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

const toCurrentUser = ({ id, name, email, role }: CurrentUser): CurrentUser => ({
  id,
  name,
  email,
  role,
});

export function authenticate(db: Db) {
  return async (request: FastifyRequest): Promise<void> => {
    const token = request.cookies[SESSION_COOKIE];
    const session = token
      ? await db.session.findUnique({
          where: { tokenHash: hashToken(token) },
          include: { user: true },
        })
      : null;

    if (!session || session.expiresAt <= new Date() || !session.user.active) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Entre no sistema para continuar.');
    }
    request.user = toCurrentUser(session.user);
  };
}

export function assertRole(user: CurrentUser, ...roles: Role[]): void {
  if (!roles.includes(user.role)) {
    throw new AppError(403, 'FORBIDDEN', 'Seu perfil não permite esta ação.');
  }
}

export const requireRole =
  (...roles: Role[]) =>
  async (request: FastifyRequest): Promise<void> =>
    assertRole(request.user, ...roles);
