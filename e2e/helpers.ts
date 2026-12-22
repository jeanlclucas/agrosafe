import { randomInt } from 'node:crypto';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { isValidCpf } from '@agrosafe/shared';

export const FARMS = { boaVista: 'Granja Boa Vista', santaClara: 'Granja Santa Clara' };

export function randomCpf(): string {
  const base = String(randomInt(1000, 999_999_999)).padStart(9, '0');
  const cpfs = Array.from({ length: 100 }, (_, digits) => base + String(digits).padStart(2, '0'));
  return cpfs.find(isValidCpf) ?? randomCpf();
}

/** Cada teste cria a própria pessoa, para poder rodar ao mesmo tempo que os outros. */
export async function createPerson(request: APIRequestContext, name: string) {
  const person = { fullName: `${name} ${randomInt(1e9)}`, cpf: randomCpf(), type: 'VISITOR' };
  const response = await request.post('/api/people', { data: person });
  expect(response.status()).toBe(201);
  return { ...person, id: (await response.json()).id as string };
}

export async function openGate(page: Page, farm: string) {
  await page.goto('/portaria');
  await page.getByLabel('Granja desta portaria').selectOption({ label: farm });
}

export async function identifyByCpf(page: Page, person: { cpf: string; fullName: string }) {
  await page.getByLabel('CPF').fill(person.cpf);
  await page.getByRole('button', { name: 'Buscar pelo CPF' }).click();
  await expect(page.getByRole('heading', { name: person.fullName })).toBeVisible();
}

/** Leva a pessoa até o resultado da tentativa de entrada. */
export async function tryEntry(page: Page, person: { cpf: string; fullName: string }) {
  await identifyByCpf(page, person);
  await page.getByRole('button', { name: 'Verificar e registrar entrada' }).click();
}
