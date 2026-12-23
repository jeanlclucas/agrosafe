import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client';

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

export function createDb(connectionString: string): Db {
  // O adaptador envia as datas em UTC sem informar o fuso. Num servidor configurado com outro
  // fuso, elas seriam gravadas com horas de diferença em relação ao now() do banco
  const adapter = new PrismaPg({ connectionString, options: '-c TimeZone=UTC' });
  return new PrismaClient({ adapter });
}
