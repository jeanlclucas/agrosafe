import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { ACCOUNTS, PASSWORD, sessionFile } from './accounts';
import { createPerson } from './helpers';

test('entrar, sair e não deixar dados na tela', async ({ page }) => {
  await page.goto('/historico');
  await page.getByLabel('E-mail').fill(ACCOUNTS.operator);
  await page.getByLabel('Senha').fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');

  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeVisible();

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeHidden();
});

test.describe('porteiro', () => {
  test.use({ storageState: sessionFile('operator') });

  test('só vê o que o perfil permite', async ({ page }) => {
    await page.goto('/auditoria');
    await expect(page).toHaveURL('/portaria');
    await expect(page.getByRole('link', { name: 'Auditoria' })).toBeHidden();

    await page.goto('/cadastros/users');
    await expect(page).toHaveURL('/cadastros/people');
    await expect(page.getByRole('cell', { name: 'Carlos Menezes', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar/ })).toHaveCount(0);

    await page.goto('/historico');
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeHidden();
  });
});

test.describe('administrador', () => {
  test.use({ storageState: sessionFile('admin') });

  test('exporta o histórico com o CPF mascarado', async ({ page }) => {
    await page.goto('/historico');
    await page.getByLabel('Pessoa ou placa').fill('Patrícia');
    await expect(page.getByRole('status').filter({ hasText: '1 registro' })).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    const file = await readFile(await (await download).path(), 'utf8');
    expect(file).toContain('Patrícia Lemos;***.000.002-**');
  });

  test('cadastra, corrige e apaga os dados de uma pessoa', async ({ page, request }) => {
    const { cpf } = await createPerson(request, 'Já cadastrada');
    await page.goto('/cadastros/people');
    await page.getByRole('button', { name: 'Cadastrar pessoa' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome completo').fill('Teste de Cadastro');
    await dialog.getByLabel('CPF').fill('111.111.111-11');
    await dialog.getByLabel('Tipo').selectOption({ label: 'Visitante' });
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog.getByText('CPF inválido')).toBeVisible();

    // Um CPF que já existe também precisa ser recusado
    await dialog.getByLabel('CPF').fill(cpf);
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();

    await dialog.getByLabel('CPF').fill('529.982.247-25');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Editar Teste de Cadastro' }).click();
    await dialog.getByLabel('Nome completo').fill('Nome Corrigido');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await page.getByRole('button', { name: 'Desativar Nome Corrigido' }).click();
    await expect(page.getByRole('cell', { name: 'Nome Corrigido', exact: true })).toBeHidden();

    await page.getByLabel('Situação').selectOption({ label: 'Inativos' });
    await page.getByRole('button', { name: 'Apagar dados de Nome Corrigido' }).click();
    const erase = dialog.getByRole('button', { name: 'Apagar dados pessoais' });
    await expect(erase).toBeDisabled();
    await dialog.getByLabel('Entendo que não dá para desfazer.').check();
    await erase.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('cell', { name: 'Pessoa removida' })).toBeVisible();
    await expect(page.getByText('Nome Corrigido')).toHaveCount(0);
  });
});
