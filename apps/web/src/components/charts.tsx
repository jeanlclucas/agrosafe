import type { Dashboard } from '@agrosafe/shared';
import { useState, type ReactNode } from 'react';

type DayRow = Dashboard['byDay'][number];
type FarmRow = Dashboard['byFarm'][number];

// O dia já vem no horário de Brasília; o meio-dia evita que o fuso do navegador mude a data
const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', options);
const shortDay = (date: string) => formatDay(date, { day: '2-digit', month: '2-digit' });
const longDay = (date: string) =>
  formatDay(date, { weekday: 'long', day: '2-digit', month: '2-digit' });

/** Maior valor do eixo: 4 divisões inteiras que cabem no maior dia. */
export function axisMax(largest: number): number {
  const step = Math.max(1, largest / 4);
  const magnitude = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 3, 4, 5, 6, 8, 10].find((factor) => factor * magnitude >= step)!;
  return Math.ceil(nice * magnitude) * 4;
}

function Figure({
  title,
  summary,
  children,
  rows,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
  rows: { label: string; entries: number; blocked: number }[];
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {summary && <p className="text-sm text-stone-600 dark:text-stone-400">{summary}</p>}
      </div>
      <ul className="flex gap-5 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-sm bg-chart-entries" />
          Entradas
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-sm bg-chart-blocked" />
          Bloqueios
        </li>
      </ul>
      {children}
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-4">
          Ver em tabela
        </summary>
        <table className="w-full max-w-lg text-left text-sm tabular-nums">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-2 font-medium">
                {title.includes('dia') ? 'Dia' : 'Granja'}
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Entradas
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Bloqueios
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, entries, blocked }) => (
              <tr key={label} className="border-t border-stone-200 dark:border-stone-800">
                <th scope="row" className="py-1.5 font-normal">
                  {label}
                </th>
                <td className="py-1.5 text-right">{entries}</td>
                <td className="py-1.5 text-right">{blocked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

export function DayChart({ rows, summary }: { rows: DayRow[]; summary: string }) {
  const [hovered, setHovered] = useState<number>();
  const max = axisMax(Math.max(...rows.map(({ entries, blocked }) => entries + blocked)));
  const labelEvery = Math.ceil(rows.length / 7);
  const active = hovered === undefined ? undefined : rows[hovered];
  const height = (value: number) => `${(value / max) * 100}%`;

  return (
    <Figure
      title="Movimento por dia"
      summary={summary}
      rows={rows.map((row) => ({ ...row, label: shortDay(row.date) }))}
    >
      <div className="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-stone-600 tabular-nums dark:text-stone-400">
        <div aria-hidden className="flex h-56 flex-col justify-between text-right">
          {[4, 3, 2, 1, 0].map((step) => (
            <span key={step} className="h-0 leading-0">
              {(max / 4) * step}
            </span>
          ))}
        </div>
        <div aria-hidden className="relative h-56" onPointerLeave={() => setHovered(undefined)}>
          <div className="absolute inset-0 flex flex-col justify-between">
            {[4, 3, 2, 1, 0].map((step) => (
              <div key={step} className="h-px bg-stone-200 dark:bg-stone-800" />
            ))}
          </div>
          <div className="absolute inset-0 flex">
            {rows.map(({ date, entries, blocked }, index) => (
              <div
                key={date}
                onPointerEnter={() => setHovered(index)}
                className={`flex h-full flex-1 flex-col items-center justify-end gap-0.5 px-px ${hovered === index ? 'bg-stone-500/10' : ''}`}
              >
                {blocked > 0 && (
                  <div
                    style={{ height: height(blocked) }}
                    className="w-full max-w-6 rounded-t bg-chart-blocked"
                  />
                )}
                {entries > 0 && (
                  <div
                    style={{ height: height(entries) }}
                    className={`w-full max-w-6 bg-chart-entries ${blocked ? '' : 'rounded-t'}`}
                  />
                )}
              </div>
            ))}
          </div>
          {active && hovered !== undefined && (
            <div
              style={{ left: `${((hovered + 0.5) / rows.length) * 100}%` }}
              className={`pointer-events-none absolute top-0 z-10 rounded-lg border border-stone-300 bg-white p-3 text-sm whitespace-nowrap text-stone-900 shadow-lg dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 ${hovered < rows.length / 2 ? 'translate-x-3' : '-translate-x-[calc(100%+0.75rem)]'}`}
            >
              <p className="mb-1">{longDay(active.date)}</p>
              <p className="flex items-center gap-2">
                <span className="h-0.5 w-3 bg-chart-entries" />
                <strong>{active.entries}</strong> entradas
              </p>
              <p className="flex items-center gap-2">
                <span className="h-0.5 w-3 bg-chart-blocked" />
                <strong>{active.blocked}</strong> bloqueios
              </p>
            </div>
          )}
        </div>
        <span />
        <div aria-hidden className="flex pt-2">
          {rows.map(({ date }, index) => (
            <span key={date} className="flex flex-1 justify-center">
              <span className="w-0 text-center whitespace-nowrap">
                <span className="inline-block -translate-x-1/2">
                  {index % labelEvery === 0 && shortDay(date)}
                </span>
              </span>
            </span>
          ))}
        </div>
      </div>
    </Figure>
  );
}

export function FarmChart({ rows }: { rows: FarmRow[] }) {
  const max = Math.max(1, ...rows.map(({ entries, blocked }) => entries + blocked));

  return (
    <Figure title="Movimento por granja" rows={rows.map((row) => ({ ...row, label: row.name }))}>
      <div aria-hidden className="space-y-3">
        {rows.map(({ id, name, entries, blocked }) => (
          <div
            key={id}
            title={`${name}: ${entries} entradas e ${blocked} bloqueios`}
            className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_1fr]"
          >
            <span className="text-sm">{name}</span>
            <div className="flex h-5 items-center gap-0.5">
              {entries > 0 && (
                <div
                  style={{ width: `${(entries / max) * 80}%` }}
                  className={`h-full bg-chart-entries ${blocked ? '' : 'rounded-r'}`}
                />
              )}
              {blocked > 0 && (
                <div
                  style={{ width: `${(blocked / max) * 80}%` }}
                  className="h-full rounded-r bg-chart-blocked"
                />
              )}
              <span className="pl-1.5 text-sm tabular-nums">{entries + blocked}</span>
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}
