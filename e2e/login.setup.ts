import { expect, test } from '@playwright/test';
import { ACCOUNTS, PASSWORD, sessionFile, type Account } from './accounts';

// Entrar uma vez por conta evita esbarrar no limite de tentativas de login
for (const account of Object.keys(ACCOUNTS) as Account[]) {
  test(`abre a sessão: ${account}`, async ({ request }) => {
    const data = { email: ACCOUNTS[account], password: PASSWORD };
    expect((await request.post('/api/auth/login', { data })).status()).toBe(200);
    await request.storageState({ path: sessionFile(account) });
  });
}
