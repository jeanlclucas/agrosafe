import type { FormField } from './resources';

export type Values = Record<string, string>;

/** Prepara um registro para o formulário, em que todo valor é texto. */
export const toValues = (fields: FormField[], row: Record<string, unknown> = {}): Values =>
  Object.fromEntries(fields.map(({ name }) => [name, String(row[name] ?? '')]));

/** Monta o que será enviado: na edição, só o que mudou. */
export function toPayload(
  fields: FormField[],
  values: Values,
  original?: Values,
): Record<string, string | number | null> {
  const payload: Record<string, string | number | null> = {};
  for (const { name, type, optional } of fields) {
    const value = values[name] ?? '';
    if (original && value === original[name]) continue;
    if (value === '' && optional) {
      if (original) payload[name] = null;
      continue;
    }
    payload[name] = type === 'number' ? Number(value) : value;
  }
  return payload;
}
