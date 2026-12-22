import { expect, it } from 'vitest';
import { isValidCnpj } from './cnpj';

it.each(['11.222.333/0001-81', '11222333000181', '12.ABC.345/01DE-35', '12abc34501de35'])(
  'aceita o CNPJ %s',
  (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  },
);

it.each(['11.222.333/0001-82', '12.ABC.345/01DE-36', '00.000.000/0000-00', '123', ''])(
  'recusa o CNPJ "%s"',
  (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(false);
  },
);
