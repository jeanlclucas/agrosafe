import { existsSync } from 'node:fs';
import { isValidCpf } from '@agrosafe/shared';
import { hashPassword } from '../src/lib/auth';
import { createDb } from '../src/lib/db';

const envFile = new URL('../../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const { DATABASE_URL, SEED_PASSWORD } = process.env;
if (!DATABASE_URL) throw new Error('Defina DATABASE_URL no .env');
if (!SEED_PASSWORD || SEED_PASSWORD.length < 10) {
  throw new Error('Defina SEED_PASSWORD no .env, com ao menos 10 caracteres');
}

const db = createDb(DATABASE_URL);
const now = Date.now();
const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000);

/** Monta um CPF fictício com dígitos verificadores corretos. */
function fakeCpf(sequence: number): string {
  const base = String(sequence).padStart(9, '0');
  for (let digits = 0; digits < 100; digits++) {
    const cpf = base + String(digits).padStart(2, '0');
    if (isValidCpf(cpf)) return cpf;
  }
  throw new Error('Não foi possível gerar o CPF');
}

async function seed(passwordHash: string) {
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

try {
  if ((await db.user.count()) > 0) {
    console.log('O banco já tem usuários. Nada foi alterado.');
  } else {
    await seed(await hashPassword(SEED_PASSWORD));
    console.log('Dados de exemplo criados. Contas: admin@, gestor@ e portaria@agrosafe.example');
  }
} finally {
  await db.$disconnect();
}
