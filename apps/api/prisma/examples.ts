import { randomUUID } from 'node:crypto';
import type { PersonType } from '@agrosafe/shared';
import type { Db } from '../src/lib/db';
import { fakeCnpj, fakeCpf } from './fake';
import { simulateMovement, type DemoPerson } from './movement';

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

/** Contas, granjas e um caso de cada situação da portaria. */
export async function createBaseExamples(db: Db, passwordHash: string): Promise<void> {
  const now = Date.now();
  const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000);

  await db.$transaction(async (tx) => {
    const user = (name: string, email: string, role: 'ADMIN' | 'MANAGER' | 'OPERATOR') =>
      tx.user.create({ data: { name, email, role, passwordHash } });
    await user('Ana Ribeiro', 'admin@agrosafe.example', 'ADMIN');
    await user('Marcos Teixeira', 'gestor@agrosafe.example', 'MANAGER');
    const operator = await user('Júlia Prado', 'portaria@agrosafe.example', 'OPERATOR');

    const farm = (name: string, code: string, city: string, downtimeHours: number) =>
      tx.farm.create({ data: { name, code, city, state: 'PR', downtimeHours } });
    const boaVista = await farm('Granja Boa Vista', 'GBV', 'Toledo', 48);
    const santaClara = await farm('Granja Santa Clara', 'GSC', 'Cascavel', 72);
    await farm('Matrizeiro Aurora', 'MAU', 'Palotina', 96);

    const company = await tx.company.create({
      data: { name: 'Transportes Exemplo', cnpj: '11222333000181' },
    });
    const truck = await tx.vehicle.create({
      data: { plate: 'ABC1D23', model: 'Volvo VM 270', type: 'Caminhão', companyId: company.id },
    });

    const employee = await tx.person.create({
      data: {
        fullName: 'Carlos Menezes',
        cpf: fakeCpf(1),
        type: 'EMPLOYEE',
        jobTitle: 'Tratador',
        homeFarmId: boaVista.id,
      },
    });
    const vet = await tx.person.create({
      data: {
        fullName: 'Patrícia Lemos',
        cpf: fakeCpf(2),
        type: 'CONTRACTOR',
        jobTitle: 'Veterinária',
      },
    });
    const driver = await tx.person.create({
      data: { fullName: 'Rogério Dias', cpf: fakeCpf(3), type: 'DRIVER', companyId: company.id },
    });
    await tx.person.create({
      data: { fullName: 'Fernanda Alves', cpf: fakeCpf(4), type: 'VISITOR' },
    });

    const stay = async (
      farmId: string,
      personId: string,
      enteredAt: Date,
      leftAt: Date | null,
      vehicleId?: string,
    ) => {
      const attempt = await tx.accessAttempt.create({
        data: {
          farmId,
          personId,
          vehicleId,
          operatorId: operator.id,
          decision: 'ALLOWED',
          attemptedAt: enteredAt,
        },
      });
      const base = {
        attemptId: attempt.id,
        farmId,
        enteredAt,
        leftAt,
        exitedById: leftAt && operator.id,
      };
      await tx.stay.createMany({
        data: [{ ...base, personId }, ...(vehicleId ? [{ ...base, vehicleId }] : [])],
      });
    };
    // Um caso de cada: dentro agora, em vazio e já liberado para outra granja
    await stay(boaVista.id, employee.id, hoursAgo(3), null);
    await stay(santaClara.id, vet.id, hoursAgo(20), hoursAgo(14));
    await stay(santaClara.id, driver.id, hoursAgo(122), hoursAgo(120), truck.id);
  });
}

/** Pessoas e dois meses de movimento, em cima dos exemplos básicos. */
export async function createMovementExamples(db: Db): Promise<void> {
  if (await db.person.findUnique({ where: { cpf: fakeCpf(FIRST_NUMBER) } })) {
    console.log('O movimento de exemplo já existe. Nada foi alterado.');
    return;
  }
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
