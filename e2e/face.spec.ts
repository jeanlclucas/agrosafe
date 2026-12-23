import { expect, test } from '@playwright/test';
import { sessionFile } from './accounts';
import { FACES, simulateCamera } from './camera';
import { createPerson, FARMS, openGate } from './helpers';

test.use({ storageState: sessionFile('manager') });

test('cadastra o rosto, reconhece em outra foto, recusa um estranho e apaga ao revogar', async ({
  browser,
  page,
  request,
}) => {
  // Os modelos rodam no processador e a captura espera a pessoa piscar
  test.setTimeout(420_000);
  const person = await createPerson(request, 'Rosto');
  const slow = { timeout: 120_000 };

  await simulateCamera(page, FACES.enrolled);
  await page.goto('/cadastros/people');
  await page.getByLabel('Buscar pelo nome').fill(person.fullName);
  await page.getByRole('button', { name: `Rosto de ${person.fullName}` }).click();
  await page.getByLabel(`${person.fullName} leu e concorda.`).check();
  await page.getByRole('button', { name: 'Registrar consentimento' }).click();
  await page.getByRole('button', { name: 'Abrir câmera' }).click();
  await expect(page.getByText(/Rosto cadastrado em/)).toBeVisible(slow);

  const gateWith = async (face: (typeof FACES)[keyof typeof FACES]) => {
    const context = await browser.newContext({ storageState: sessionFile('operator') });
    const gate = await context.newPage();
    await simulateCamera(gate, face);
    await openGate(gate, FARMS.boaVista);
    await gate.getByRole('button', { name: 'Abrir câmera' }).click();
    return gate;
  };
  const known = await gateWith(FACES.samePerson);
  await expect(known.getByRole('heading', { name: person.fullName })).toBeVisible(slow);
  await expect(known.getByText('Reconhecido pelo rosto')).toBeVisible();

  const unknown = await gateWith(FACES.stranger);
  await expect(unknown.getByText('Rosto não reconhecido.')).toBeVisible(slow);

  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Revogar consentimento' }).click();
  await expect(page.getByText(/leu e concorda/)).toBeVisible();
  await expect(page.getByText(/Rosto cadastrado em/)).toBeHidden();
});

test('explica quando a câmera é negada e mantém o CPF disponível', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('negada', 'NotAllowedError'));
  });
  await openGate(page, FARMS.boaVista);
  await page.getByRole('button', { name: 'Abrir câmera' }).click();
  await expect(page.getByRole('alert')).toContainText('não tem permissão para usar a câmera');
  await expect(page.getByLabel('CPF')).toBeEnabled();
});
