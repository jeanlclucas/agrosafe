import { z } from 'zod';

const envSchema = z.object({
  // Sem a variável, vale o modo mais rígido: esquecer de defini-la não pode afrouxar a segurança
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Chave que protege as assinaturas faciais no banco: 32 bytes em base64. */
  FACE_KEY: z
    .string()
    .transform((value) => Buffer.from(value, 'base64'))
    .refine((key) => key.length === 32, 'Gere com: openssl rand -base64 32'),
  /** Quantos proxies da hospedagem ficam na frente da API. Define o IP usado nos limites. */
  TRUSTED_PROXIES: z.coerce.number().int().min(0).max(5).default(0),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),
  /** Site público de demonstração: entrada sem senha, cadastros travados e banco recriado. */
  DEMO_MODE: z.stringbool().default(false),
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
