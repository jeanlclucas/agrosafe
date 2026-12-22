import { describe, expect, it } from 'vitest';
import { isValidCpf, maskCpf } from './cpf';

describe('isValidCpf', () => {
  it.each(['529.982.247-25', '52998224725', '111.444.777-35'])('aceita %s', (cpf) => {
    expect(isValidCpf(cpf)).toBe(true);
  });

  it.each(['529.982.247-24', '529.982.247-15', '111.111.111-11', '123', '', 'abc'])(
    'recusa "%s"',
    (cpf) => {
      expect(isValidCpf(cpf)).toBe(false);
    },
  );
});

describe('maskCpf', () => {
  it('mostra só os dígitos do meio', () => {
    expect(maskCpf('52998224725')).toBe('***.982.247-**');
  });

  it('não revela nada de um valor incompleto', () => {
    expect(maskCpf('5299')).toBe('***.***.***-**');
  });
});
