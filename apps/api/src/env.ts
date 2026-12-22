import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Chave que protege as assinaturas faciais no banco: 32 bytes em base64. */
  FACE_KEY: z
    .string()
    .transform((value) => Buffer.from(value, 'base64'))
    .refine((key) => key.length === 32, 'Gere com: openssl rand -base64 32'),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),
});

export type Env = z.infer<typeof envSchema>;

/** Interrompe a inicialização se alguma variável estiver errada. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  // API_PORT tem prioridade; PORT é a variável que as hospedagens costumam definir
  const result = envSchema.safeParse({ ...source, PORT: source.API_PORT ?? source.PORT });
  if (!result.success) {
    throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
