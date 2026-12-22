export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '');
}

function checkDigit(digits: string): number {
  // Pesos decrescentes que terminam em 2, conforme o cálculo oficial do CPF
  const sum = [...digits].reduce(
    (total, digit, index) => total + Number(digit) * (digits.length + 1 - index),
    0,
  );
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

export function isValidCpf(value: string): boolean {
  const cpf = normalizeCpf(value);
  // Sequências repetidas (111.111.111-11) passam no cálculo, mas não são CPFs válidos
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;

  return (
    checkDigit(cpf.slice(0, 9)) === Number(cpf[9]) &&
    checkDigit(cpf.slice(0, 10)) === Number(cpf[10])
  );
}

/** Esconde parte do CPF para exibição em telas e relatórios (LGPD). */
export function maskCpf(value: string): string {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11) return '***.***.***-**';
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}
