import { describe, expect, it } from 'vitest';
import { toPayload, toValues } from './form';
import type { FormField } from './resources';

const fields: FormField[] = [
  { name: 'name', label: 'Nome' },
  { name: 'phone', label: 'Telefone', optional: true },
  { name: 'hours', label: 'Horas', type: 'number' },
];

describe('toPayload', () => {
  it('ao criar, envia os números como número e omite o opcional vazio', () => {
    expect(toPayload(fields, { name: 'Sol', phone: '', hours: '48' })).toEqual({
      name: 'Sol',
      hours: 48,
    });
  });

  it('ao editar, envia só o que mudou e limpa o opcional apagado', () => {
    const original = toValues(fields, { name: 'Sol', phone: '44999990000', hours: 48 });
    expect(toPayload(fields, original, original)).toEqual({});
    expect(toPayload(fields, { ...original, phone: '', hours: '0' }, original)).toEqual({
      phone: null,
      hours: 0,
    });
  });
});
