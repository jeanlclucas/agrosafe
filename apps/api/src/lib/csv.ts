export type CsvColumn<T> = [title: string, value: (row: T) => string | null | undefined];

function escape(value: string): string {
  // Um texto que começa com estes sinais seria executado como fórmula pela planilha
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Gera um CSV que o Excel em português abre direto: ponto e vírgula e marca de UTF-8. */
export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const lines = [
    columns.map(([title]) => title),
    ...rows.map((row) => columns.map(([, value]) => value(row) ?? '')),
  ];
  return `\uFEFF${lines.map((line) => line.map(escape).join(';')).join('\r\n')}\r\n`;
}
