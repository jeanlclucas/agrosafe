import { expect, test } from '@playwright/test';
import { sessionFile } from './accounts';
import { createPerson, FARMS, identifyByCpf, openGate, tryEntry } from './helpers';

test.describe('gestor', () => {
  test.use({ storageState: sessionFile('manager') });

  test('bloqueia quem veio de outra granja, libera com justificativa e guarda no histórico', async ({
    page,
    request,
  }) => {
    const person = await createPerson(request, 'Visita');
    await openGate(page, FARMS.santaClara);
    await tryEntry(page, person);
    // O foco vai ao resultado para o leitor de tela anunciá-lo
    await expect(page.getByRole('heading', { name: 'LIBERADO' })).toBeFocused();

    await page.getByRole('button', { name: 'Próxima pessoa' }).click();
    await identifyByCpf(page, person);
    await page.getByRole('button', { name: 'Registrar saída' }).click();
    await expect(page.getByRole('heading', { name: 'SAÍDA REGISTRADA' })).toBeVisible();

    await openGate(page, FARMS.boaVista);
    await tryEntry(page, person);
    await expect(page.getByRole('heading', { name: 'BLOQUEADO' })).toBeVisible();
    await expect(page.getByText(`A pessoa esteve em ${FARMS.santaClara}`)).toBeVisible();
    // A Boa Vista exige 48 horas
    await expect(page.getByText(/^47:59:\d\d$/)).toBeVisible();

    await page.getByLabel('Justificativa').fill('Atendimento de emergência');
    await page.getByRole('button', { name: 'Liberar entrada' }).click();
    await expect(page.getByRole('heading', { name: 'LIBERADO' })).toBeVisible();

    await page.getByRole('link', { name: 'Histórico' }).click();
    await page.getByLabel('Pessoa ou placa').fill(person.fullName);
    await expect(page.getByText('3 registros')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Atendimento de emergência' })).toBeVisible();
  });
});

test.describe('porteiro', () => {
  test.use({ storageState: sessionFile('operator') });

  test('não pode liberar um bloqueio', async ({ page, request }) => {
    const person = await createPerson(request, 'Bloqueada');
    await openGate(page, FARMS.santaClara);
    await tryEntry(page, person);
    await expect(page.getByRole('heading', { name: 'LIBERADO' })).toBeVisible();

    // Sem a saída registrada, não dá para saber desde quando contar o prazo
    await openGate(page, FARMS.boaVista);
    await identifyByCpf(page, person);
    await expect(page.getByText(`Ainda consta dentro de ${FARMS.santaClara}`)).toBeVisible();
    await page.getByRole('button', { name: 'Verificar e registrar entrada' }).click();
    await expect(page.getByRole('heading', { name: 'BLOQUEADO' })).toBeVisible();

    await page.goto('/dentro');
    await page.getByRole('button', { name: `Registrar saída de ${person.fullName}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar saída' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByText(person.fullName)).toHaveCount(0);

    await openGate(page, FARMS.boaVista);
    await tryEntry(page, person);
    await expect(page.getByRole('heading', { name: 'BLOQUEADO' })).toBeVisible();
    await expect(page.getByLabel('Justificativa')).toBeHidden();
  });

  test('ocupa a tela inteira e volta ao normal', async ({ page }) => {
    await openGate(page, FARMS.boaVista);
    await page.getByRole('button', { name: 'Tela cheia' }).click();
    await expect(page.getByRole('button', { name: 'Sair da tela cheia' })).toBeVisible();
    await expect(page.getByLabel('CPF')).toBeVisible();
    await page.getByRole('button', { name: 'Sair da tela cheia' }).click();
    await expect(page.getByLabel('Granja desta portaria')).toBeVisible();
  });
});
