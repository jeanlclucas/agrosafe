import type { ReactNode } from 'react';

export interface Column<T> {
  title: string;
  render: (row: T) => ReactNode;
}

/** Tabela que, no celular, vira uma lista em que cada valor leva o nome da coluna. */
export function Table<T extends { id: string }>({
  caption,
  columns,
  rows,
  stale = false,
}: {
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  stale?: boolean;
}) {
  return (
    // Os papéis explícitos preservam a tabela para leitores de tela quando o CSS muda o display
    <table role="table" className={`w-full text-left text-sm ${stale ? 'opacity-60' : ''}`}>
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className="hidden md:table-header-group">
        <tr role="row" className="border-b border-stone-300 dark:border-stone-700">
          {columns.map(({ title }) => (
            <th key={title} role="columnheader" scope="col" className="px-3 py-2 font-medium">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr
            key={row.id}
            role="row"
            className="block border-b border-stone-200 py-3 md:table-row md:py-0 dark:border-stone-800"
          >
            {columns.map(({ title, render }) => (
              <td
                key={title}
                role="cell"
                className="flex justify-between gap-4 py-1 text-right md:table-cell md:px-3 md:py-3 md:text-left"
              >
                <span
                  aria-hidden
                  className="text-left text-stone-600 md:hidden dark:text-stone-400"
                >
                  {title}
                </span>
                <span className="min-w-0 wrap-break-word">{render(row)}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
