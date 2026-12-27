import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sessionFile } from './accounts';

test.beforeEach(({ page }) =>
  page.route('**/api/health', (route) =>
    route.fulfill({ json: { status: 'ok', version: '0.0.0', demo: true } }),
  ),
);

test('a demonstração oferece os dois perfis no lugar da senha', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Entrar como gestor' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar como porteiro' })).toBeVisible();
  await expect(page.getByLabel('Senha')).toBeHidden();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('com o servidor dormindo, explica a espera e deixa testar a regra', async ({ page }) => {
  let wakeUp = () => {};
  const awake = new Promise<void>((resolve) => (wakeUp = resolve));
  await page.route('**/api/auth/me', async (route) => {
    await awake;
    await route.continue();
  });
  await page.goto('/');
  await expect(page.getByText('O servidor está iniciando')).toBeVisible();
  await expect(page.getByText('BLOQUEADO')).toBeVisible();
  await expect(page.getByText('Pode entrar em 2 dias.')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('slider').fill('72');
  await expect(page.getByText('LIBERADO')).toBeVisible();

  // Quem está usando o exemplo decide quando sair dele
  wakeUp();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: 'Entrar como gestor' })).toBeVisible();
});

test('quem só esperou segue direto para a entrada', async ({ page }) => {
  await page.route('**/api/auth/me', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto('/');
  await expect(page.getByText('O servidor está iniciando')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar como gestor' })).toBeVisible();
});

test.describe('dentro da demonstração', () => {
  test.use({ storageState: sessionFile('manager') });

  test('troca a câmera por pessoas prontas e esconde as alterações', async ({ page }) => {
    await page.goto('/portaria');
    await page.getByLabel('Granja desta portaria').selectOption({ label: 'Granja Boa Vista' });
    await expect(page.getByText('Não digite dados reais')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir câmera' })).toBeHidden();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    for (const name of ['Patrícia Lemos', 'Rogério Dias', 'Carlos Menezes']) {
      await page.getByRole('button', { name }).click();
      await expect(page.getByRole('heading', { name })).toBeVisible();
      await page.getByRole('button', { name: 'Não é esta pessoa' }).click();
    }

    await page.goto('/cadastros/people');
    await expect(page.getByRole('cell', { name: 'Rogério Dias', exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Cadastrar|Editar|Rosto|Desativar/ }),
    ).toHaveCount(0);
  });
});
