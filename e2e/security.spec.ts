import { expect, test } from '@playwright/test';
import { sessionFile } from './accounts';
import { createPerson } from './helpers';

test.use({ storageState: sessionFile('manager') });

test('um nome com código não é executado e nenhuma tela viola a política de segurança', async ({
  page,
  request,
}) => {
  const violations: string[] = [];
  await page.exposeFunction('reportViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', ({ violatedDirective, sourceFile }) => {
      // Antivírus e extensões injetam código próprio na página, e isso não é do sistema
      if (sourceFile && !sourceFile.startsWith(location.origin)) return;
      const report = (window as unknown as { reportViolation: (text: string) => void })
        .reportViolation;
      report(`${violatedDirective}: ${sourceFile}`);
    });
  });
  page.on('dialog', (dialog) => {
    violations.push(`alerta aberto: ${dialog.message()}`);
    void dialog.dismiss();
  });

  const { fullName } = await createPerson(request, '<img src=x onerror=alert(1)>');
  const response = await page.goto('/cadastros/people');
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'");
  await page.getByLabel('Buscar pelo nome').fill(fullName);
  await expect(page.getByRole('cell', { name: fullName, exact: true })).toBeVisible();

  for (const path of ['/portaria', '/dentro', '/painel', '/historico']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  expect(violations).toEqual([]);
});

test('o cookie da sessão não pode ser lido por código da página', async ({ page }) => {
  await page.goto('/portaria');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.cookie)).toBe('');
});
