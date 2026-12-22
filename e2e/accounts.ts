export const WEB_PORT = 5174;
export const API_PORT = 3399;

/** Só existe no banco descartável dos testes. */
export const PASSWORD = 'senha-descartavel-e2e';

export const ACCOUNTS = {
  operator: 'portaria@agrosafe.example',
  manager: 'gestor@agrosafe.example',
  admin: 'admin@agrosafe.example',
} as const;
export type Account = keyof typeof ACCOUNTS;

/** Arquivo com a sessão já aberta de cada conta. */
export const sessionFile = (account: Account) => `e2e/.auth/${account}.json`;
