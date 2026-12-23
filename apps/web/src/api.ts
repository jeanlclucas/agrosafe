import type {
  Dashboard,
  Decision,
  FaceCheckResult,
  HealthResponse,
  PersonType,
  Role,
} from '@agrosafe/shared';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** Perfis abertos aos visitantes da demonstração. */
export type DemoRole = Exclude<Role, 'ADMIN'>;

export interface Page<T> {
  items: T[];
  total: number;
}

export interface Named {
  id: string;
  name: string;
}

export interface Person {
  id: string;
  fullName: string;
  /** Vazio só depois que os dados pessoais são apagados. */
  cpf: string | null;
  type: PersonType;
  jobTitle: string | null;
  phone: string | null;
  companyId: string | null;
  homeFarmId: string | null;
  active: boolean;
  anonymizedAt: string | null;
  face: { createdAt: string } | null;
}

export interface PersonDetails extends Person {
  consents: { id: string; version: string; acceptedAt: string }[];
}

export interface Farm extends Named {
  code: string;
  city: string;
  state: string;
  downtimeHours: number;
  active: boolean;
}

export interface Company extends Named {
  cnpj: string;
  phone: string | null;
  active: boolean;
}

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  type: string;
  companyId: string | null;
  company: { name: string } | null;
  active: boolean;
}

export interface User extends CurrentUser {
  active: boolean;
}

export interface Attempt {
  id: string;
  decision: Decision;
  justification: string | null;
  attemptedAt: string;
  farm: { name: string };
  person: { fullName: string; type: PersonType };
  vehicle: { plate: string } | null;
  operator: { name: string };
  faceCheck: { similarity: number | null } | null;
  blocks: {
    subject: 'PERSON' | 'VEHICLE';
    reason: 'DOWNTIME_ACTIVE' | 'EXIT_NOT_RECORDED';
    releaseAt: string | null;
    originFarm: Named;
  }[];
}

export interface HistoryItem extends Attempt {
  stays: { leftAt: string | null }[];
}

interface OpenStay {
  enteredAt: string;
  farm: Named;
}

export interface InsideItem extends OpenStay {
  id: string;
  person: { id: string; fullName: string; type: PersonType } | null;
  vehicle: { id: string; plate: string; model: string } | null;
}

export interface AuditItem {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  user: { name: string };
}

export interface EntryInput {
  farmId: string;
  personId: string;
  vehicleId?: string;
  faceCheckId?: string;
  override?: { justification: string };
}

export interface ExitInput {
  farmId: string;
  personId: string;
  vehicleId?: string;
  correction?: { leftAt: string; justification: string };
}

export type Filters = Record<string, string | number | boolean | undefined>;

/** Erro devolvido pela API, com uma mensagem que pode ser mostrada na tela. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Mensagens por campo, quando os dados enviados são inválidos. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function send(method: string, path: string, body?: object): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'Sem conexão com o servidor.');
  }
  if (response.ok) return response;

  const data = await response.json().catch(() => undefined);
  const issues: { field: string; message: string }[] = data?.issues ?? [];
  throw new ApiError(
    response.status,
    data?.code ?? 'UNAVAILABLE',
    data?.message ?? 'O servidor não respondeu. Tente de novo.',
    Object.fromEntries(issues.map(({ field, message }) => [field, message])),
  );
}

async function request<T>(method: string, path: string, body?: object): Promise<T> {
  const response = await send(method, path, body);
  return response.status === 204 ? (undefined as T) : response.json();
}

/** Monta a consulta ignorando filtros vazios. */
function query(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return `?${params}`;
}

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Algo deu errado. Tente de novo.';

export const api = {
  health: () => request<HealthResponse>('GET', '/health'),
  /** Usuário conectado, ou `null` se não houver sessão. */
  me: () =>
    request<CurrentUser>('GET', '/auth/me').catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  login: (email: string, password: string) =>
    request<CurrentUser>('POST', '/auth/login', { email, password }),
  loginDemo: (role: DemoRole) => request<CurrentUser>('POST', '/auth/demo', { role }),
  logout: () => request<void>('POST', '/auth/logout'),

  list: <T>(resource: string, filters: Filters) =>
    request<Page<T>>('GET', `/${resource}${query(filters)}`),
  create: (resource: string, data: object) => request<void>('POST', `/${resource}`, data),
  update: (resource: string, id: string, data: object) =>
    request<void>('PATCH', `/${resource}/${id}`, data),

  person: (id: string) => request<PersonDetails>('GET', `/people/${id}`),
  personByCpf: (cpf: string) => request<PersonDetails>('POST', '/people/lookup', { cpf }),

  giveConsent: (id: string) => request<void>('POST', `/people/${id}/consent`),
  revokeConsent: (id: string) => request<void>('DELETE', `/people/${id}/consent`),
  enrollFace: (id: string, samples: number[][]) =>
    request<void>('PUT', `/people/${id}/face`, { samples }),
  identifyFace: (vector: number[]) =>
    request<FaceCheckResult>('POST', '/faces/identify', { vector }),

  anonymize: (id: string) => request<void>('POST', `/people/${id}/anonymize`),
  situation: (personId: string) =>
    request<{ person: OpenStay | null }>('GET', `/access/situation${query({ personId })}`),
  enter: (input: EntryInput) => request<Attempt>('POST', '/access/entries', input),
  leave: (input: ExitInput) => request<{ leftAt: string }>('POST', '/access/exits', input),
  dashboard: (days: number) => request<Dashboard>('GET', `/dashboard${query({ days })}`),
  exportHistory: async (filters: Filters) =>
    (await send('GET', `/access/attempts/export${query(filters)}`)).blob(),
};
