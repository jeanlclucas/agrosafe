export function normalizeCnpj(value: string): string {
  return value.replace(/[^\dA-Za-z]/g, '').toUpperCase();
}

function checkDigit(characters: string): number {
  // Pesos de 2 a 9, da direita para a esquerda
  const sum = [...characters]
    .reverse()
    .reduce((total, char, index) => total + (char.charCodeAt(0) - 48) * ((index % 8) + 2), 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** Aceita o CNPJ numérico e o alfanumérico, emitido desde julho de 2026. */
export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeCnpj(value);
  if (!/^[\dA-Z]{12}\d{2}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false;

  return (
    checkDigit(cnpj.slice(0, 12)) === Number(cnpj[12]) &&
    checkDigit(cnpj.slice(0, 13)) === Number(cnpj[13])
  );
}

/** Mostra o CNPJ guardado só com letras e números no formato 00.000.000/0000-00. */
export function formatCnpj(cnpj: string): string {
  return cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
}
