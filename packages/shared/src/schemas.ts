import { z } from 'zod';
import { isValidCnpj, normalizeCnpj } from './cnpj';
import { isValidCpf, normalizeCpf } from './cpf';

export const ROLES = ['ADMIN', 'MANAGER', 'OPERATOR'] as const;
export type Role = (typeof ROLES)[number];

export const PERSON_TYPES = ['EMPLOYEE', 'VISITOR', 'CONTRACTOR', 'DRIVER'] as const;
export type PersonType = (typeof PERSON_TYPES)[number];

export const DECISIONS = ['ALLOWED', 'BLOCKED', 'OVERRIDDEN'] as const;
export type Decision = (typeof DECISIONS)[number];

const id = z.uuid('Identificador inválido');
const text = (max = 120) => z.string().trim().min(2, 'Informe ao menos 2 caracteres').max(max);
const phone = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .refine((value) => /^\d{10,11}$/.test(value), 'Informe o telefone com DDD');
const cpf = z.string().refine(isValidCpf, 'CPF inválido').transform(normalizeCpf);
const cnpj = z.string().refine(isValidCnpj, 'CNPJ inválido').transform(normalizeCnpj);
const plate = z
  .string()
  .transform((value) => value.replace(/[^\dA-Za-z]/g, '').toUpperCase())
  .refine((value) => /^[A-Z]{3}\d[A-Z\d]\d{2}$/.test(value), 'Placa inválida');
const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido').max(254));
// O limite superior evita gastar CPU gerando o hash de textos enormes
const newPassword = z.string().min(10, 'Use ao menos 10 caracteres').max(128);

/** Alteração parcial: só o que for enviado muda, inclusive a situação do cadastro. */
const patchOf = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema
    .extend({ active: z.boolean() })
    .partial()
    .refine((value) => Object.keys(value).length > 0, 'Informe o que deve mudar');

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'Informe a senha').max(128),
});

export const farmSchema = z.strictObject({
  name: text(),
  code: z.string().trim().toUpperCase().min(2).max(20),
  city: text(),
  state: z.string().trim().toUpperCase().length(2, 'Use a sigla do estado'),
  downtimeHours: z.number().int().min(0).max(720, 'O máximo é 720 horas (30 dias)'),
});
export const farmPatchSchema = patchOf(farmSchema);

export const companySchema = z.strictObject({ name: text(), cnpj, phone: phone.nullish() });
export const companyPatchSchema = patchOf(companySchema);

export const personSchema = z.strictObject({
  fullName: text(),
  cpf,
  type: z.enum(PERSON_TYPES),
  jobTitle: text().nullish(),
  phone: phone.nullish(),
  companyId: id.nullish(),
  homeFarmId: id.nullish(),
});
export const personPatchSchema = patchOf(personSchema);
export const personLookupSchema = z.strictObject({ cpf });

export const vehicleSchema = z.strictObject({
  plate,
  model: text(),
  type: text(40),
  companyId: id.nullish(),
});
export const vehiclePatchSchema = patchOf(vehicleSchema);

export const userSchema = z.strictObject({
  name: text(),
  email,
  password: newPassword,
  role: z.enum(ROLES),
});
export const userPatchSchema = patchOf(userSchema);

const justification = z
  .string()
  .trim()
  .min(10, 'Explique o motivo (mínimo 10 caracteres)')
  .max(500);

/** Tamanho da assinatura que o modelo facial gera. */
export const FACE_VECTOR_LENGTH = 128;
export const FACE_SAMPLES = 3;

const faceVector = z
  .array(z.number().min(-1).max(1))
  .length(FACE_VECTOR_LENGTH)
  .refine((vector) => Math.abs(Math.hypot(...vector) - 1) < 0.01, 'Assinatura facial inválida');

export const faceEnrollSchema = z.strictObject({
  samples: z.array(faceVector).length(FACE_SAMPLES),
});
export const faceIdentifySchema = z.strictObject({ vector: faceVector });

export const entrySchema = z.strictObject({
  farmId: id,
  personId: id,
  vehicleId: id.nullish(),
  /** Identificação feita pelo rosto. Sem ela, a entrada fica registrada como manual. */
  faceCheckId: id.optional(),
  /** Liberação excepcional de um bloqueio por prazo, feita por um gestor. */
  override: z.strictObject({ justification }).optional(),
});

export const exitSchema = z.strictObject({
  farmId: id,
  personId: id,
  vehicleId: id.nullish(),
  /** Saída que não foi registrada na hora, corrigida por um gestor. */
  correction: z.strictObject({ leftAt: z.coerce.date(), justification }).optional(),
});

export const idParamSchema = z.object({ id });

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const listQuerySchema = pageSchema.extend({
  q: z.string().trim().max(120).optional(),
  active: z.stringbool().optional(),
});

export const insideQuerySchema = pageSchema.extend({ farmId: id.optional() });

export const attemptFilterSchema = z.object({
  /** Parte do nome da pessoa ou da placa. */
  q: z.string().trim().max(120).optional(),
  farmId: id.optional(),
  personId: id.optional(),
  decision: z.enum(DECISIONS).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export const attemptQuerySchema = attemptFilterSchema.extend(pageSchema.shape);

export const situationQuerySchema = z.object({ personId: id, vehicleId: id.optional() });

export const DASHBOARD_DAYS = [7, 30, 90] as const;
export const dashboardQuerySchema = z.object({
  days: z.coerce.number().pipe(z.literal(DASHBOARD_DAYS)).default(7),
});

export const pageQuerySchema = pageSchema;
