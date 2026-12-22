import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { PersonType } from '@agrosafe/shared';
import { createDb } from '../src/lib/db';
import { fakeCnpj, fakeCpf } from './fake';
import { simulateMovement, type DemoPerson } from './movement';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');

interface Example {
  name: string;
  type: PersonType;
  jobTitle?: string;
  farm?: string;
  company?: string;
  plate?: string;
  night?: boolean;
}

// Pessoas, empresas e placas inventadas
const PEOPLE: Example[] = [
  { name: 'Antônio Barreto', type: 'EMPLOYEE', jobTitle: 'Tratador', farm: 'GBV' },
  { name: 'Luciana Prates', type: 'EMPLOYEE', jobTitle: 'Supervisora', farm: 'GBV' },
  { name: 'Jonas Freitas', type: 'EMPLOYEE', jobTitle: 'Vigia', farm: 'GBV', night: true },
  { name: 'Marlene Duarte', type: 'EMPLOYEE', jobTitle: 'Tratadora', farm: 'GSC' },
  { name: 'Valdir Koch', type: 'EMPLOYEE', jobTitle: 'Tratador', farm: 'GSC' },
  { name: 'Sílvia Moraes', type: 'EMPLOYEE', jobTitle: 'Auxiliar', farm: 'MAU' },
  { name: 'Heitor Campos', type: 'CONTRACTOR', jobTitle: 'Veterinário', company: 'Vet Oeste' },
  { name: 'Bianca Rezende', type: 'CONTRACTOR', jobTitle: 'Zootecnista', company: 'Vet Oeste' },
  { name: 'Otávio Lins', type: 'CONTRACTOR', jobTitle: 'Eletricista' },
  { name: 'Cláudio Peixoto', type: 'DRIVER', company: 'Rações Vale Verde', plate: 'BRV4E56' },
  { name: 'Renata Siqueira', type: 'DRIVER', company: 'Rações Vale Verde', plate: 'QWE7F89' },
  { name: 'Ivo Machado', type: 'DRIVER', company: 'Rações Vale Verde', plate: 'JKL2M34' },
  { name: 'Teresa Antunes', type: 'VISITOR' },
];
const JUSTIFICATIONS = [
  'Atendimento veterinário de emergência no lote 3',
  'Entrega de ração sem outro veículo disponível',
  'Reparo urgente na ventilação do aviário 2',
];
// Longe dos números do seed, para não repetir um CPF
const FIRST_NUMBER = 700_000_001;

const db = createDb(process.env.DATABASE_URL);

async function createExamples() {
  const [farms, operator, manager] = await Promise.all([
    db.farm.findMany({ where: { code: { in: ['GBV', 'GSC', 'MAU'] } }, orderBy: { code: 'asc' } }),
    db.user.findFirst({ where: { role: 'OPERATOR' } }),
    db.user.findFirst({ where: { role: 'MANAGER' } }),
  ]);
  if (farms.length < 3 || !operator || !manager) {
    throw new Error('Rode antes: npm run db:seed');
  }

  await db.$transaction(
    async (tx) => {
      const companies = new Map<string, string>();
      const people: DemoPerson[] = [];
      for (const [index, example] of PEOPLE.entries()) {
        const { name, type, jobTitle, plate, night } = example;
        if (example.company && !companies.has(example.company)) {
          const cnpj = fakeCnpj(90_000_001 + companies.size);
          const { id } = await tx.company.create({ data: { name: example.company, cnpj } });
          companies.set(example.company, id);
        }
        const companyId = example.company && companies.get(example.company);
        const homeFarmId = farms.find(({ code }) => code === example.farm)?.id;
        const vehicle = plate
          ? await tx.vehicle.create({
              data: { plate, model: 'Mercedes Atego 1719', type: 'Caminhão', companyId },
            })
          : undefined;
        const person = await tx.person.create({
          data: {
            fullName: name,
            cpf: fakeCpf(FIRST_NUMBER + index),
            type,
            jobTitle,
            companyId,
            homeFarmId,
          },
        });
        people.push({ id: person.id, homeFarmId, vehicleId: vehicle?.id, night });
      }

      const attempts = simulateMovement(farms, people, new Date()).map((attempt) => ({
        ...attempt,
        id: randomUUID(),
        faceCheckId: attempt.byFace ? randomUUID() : null,
      }));
      await tx.faceCheck.createMany({
        data: attempts.flatMap(({ faceCheckId, personId, attemptedAt }) =>
          faceCheckId
            ? { id: faceCheckId, operatorId: operator.id, personId, createdAt: attemptedAt }
            : [],
        ),
      });
      await tx.accessAttempt.createMany({
        data: attempts.map(
          ({ id, farmId, personId, vehicleId, decision, attemptedAt, faceCheckId }, index) => ({
            id,
            farmId,
            personId,
            vehicleId,
            decision,
            attemptedAt,
            faceCheckId,
            operatorId: decision === 'OVERRIDDEN' ? manager.id : operator.id,
            justification:
              decision === 'OVERRIDDEN' ? JUSTIFICATIONS[index % JUSTIFICATIONS.length] : null,
          }),
        ),
      });
      await tx.accessBlock.createMany({
        data: attempts.flatMap(({ id, blocks }) =>
          blocks.map((block) => ({ ...block, attemptId: id })),
        ),
      });
      await tx.stay.createMany({
        data: attempts.flatMap(
          ({ id, farmId, personId, vehicleId, attemptedAt, leftAt, decision }) => {
            if (decision === 'BLOCKED') return [];
            const stay = {
              attemptId: id,
              farmId,
              enteredAt: attemptedAt,
              leftAt,
              exitedById: leftAt && operator.id,
            };
            return [{ ...stay, personId }, ...(vehicleId ? [{ ...stay, vehicleId }] : [])];
          },
        ),
      });
      const count = (decision: string) =>
        attempts.filter((item) => item.decision === decision).length;
      console.log(
        `Movimento de exemplo criado: ${count('ALLOWED')} entradas, ${count('BLOCKED')} bloqueios e ${count('OVERRIDDEN')} liberações por gestor.`,
      );
    },
    { timeout: 60_000 },
  );
}

try {
  if (await db.person.findUnique({ where: { cpf: fakeCpf(FIRST_NUMBER) } })) {
    console.log('O movimento de exemplo já existe. Nada foi alterado.');
  } else {
    await createExamples();
  }
} finally {
  await db.$disconnect();
}
