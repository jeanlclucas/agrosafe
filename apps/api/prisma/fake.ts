import { isValidCnpj, isValidCpf } from '@agrosafe/shared';

/** Monta um CPF fictício com dígitos verificadores corretos. */
export function fakeCpf(sequence: number): string {
  const base = String(sequence).padStart(9, '0');
  for (let digits = 0; digits < 100; digits++) {
    const cpf = base + String(digits).padStart(2, '0');
    if (isValidCpf(cpf)) return cpf;
  }
  throw new Error('Não foi possível gerar o CPF');
}

/** Monta um CNPJ fictício com dígitos verificadores corretos. */
export function fakeCnpj(sequence: number): string {
  const base = `${String(sequence).padStart(8, '0')}0001`;
  for (let digits = 0; digits < 100; digits++) {
    const cnpj = base + String(digits).padStart(2, '0');
    if (isValidCnpj(cnpj)) return cnpj;
  }
  throw new Error('Não foi possível gerar o CNPJ');
}
