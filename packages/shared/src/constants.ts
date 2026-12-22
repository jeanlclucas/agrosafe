// Fora de schemas.ts para que a interface use estas listas sem levar a biblioteca de validação
export const ROLES = ['ADMIN', 'MANAGER', 'OPERATOR'] as const;
export type Role = (typeof ROLES)[number];

export const PERSON_TYPES = ['EMPLOYEE', 'VISITOR', 'CONTRACTOR', 'DRIVER'] as const;
export type PersonType = (typeof PERSON_TYPES)[number];

export const DECISIONS = ['ALLOWED', 'BLOCKED', 'OVERRIDDEN'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Tamanho da assinatura que o modelo facial gera. */
export const FACE_VECTOR_LENGTH = 128;
export const FACE_SAMPLES = 3;

/** Períodos que o painel oferece. */
export const DASHBOARD_DAYS = [7, 30, 90] as const;
