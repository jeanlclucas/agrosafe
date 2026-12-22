import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sessionFile } from './accounts';

const PAGES = [
  ['/portaria', 'Portaria'],
  ['/dentro', 'Dentro agora'],
  ['/painel', 'Painel'],
  ['/historico', 'Histórico'],
  ['/cadastros/people', 'Cadastros'],
  ['/auditoria', 'Auditoria'],
] as const;

test.use({ storageState: sessionFile('admin') });

for (const colorScheme of ['light', 'dark'] as const) {
  test(`segue as regras de acessibilidade no tema ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const [path, title] of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).analyze();
      const summary = violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`);
      expect.soft(summary, path).toEqual([]);
    }
  });
}

test('cabe na tela do celular', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [path, title] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.waitForLoadState('networkidle');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect.soft(width, path).toBeLessThanOrEqual(360);
  }
});
