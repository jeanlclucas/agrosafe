import { DASHBOARD_DAYS, type Dashboard as Summary } from '@agrosafe/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, errorMessage } from '../api';
import { DayChart, FarmChart } from '../components/charts';
import { Notice, PageHeader, Select } from '../components/ui';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border-l-2 border-stone-300 pl-4 dark:border-stone-700">
      <dt className="text-sm text-stone-600 dark:text-stone-400">{label}</dt>
      <dd className="text-3xl font-semibold tabular-nums">{value.toLocaleString('pt-BR')}</dd>
    </div>
  );
}

const sum = (rows: Summary['byDay'], key: 'entries' | 'blocked') =>
  rows.reduce((total, row) => total + row[key], 0);

export function Dashboard() {
  const [days, setDays] = useState<number>(DASHBOARD_DAYS[0]);
  const { data, isPending, isError, error, isPlaceholderData } = useQuery({
    queryKey: ['dashboard', days],
    queryFn: () => api.dashboard(days),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return (
    <div className="space-y-8">
      <PageHeader title="Painel" />
      {isPending && <p role="status">Carregando…</p>}
      {isError && <Notice kind="error">{errorMessage(error)}</Notice>}
      {data && (
        <>
          <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <Stat label="Pessoas dentro agora" value={data.inside.people} />
            <Stat label="Veículos dentro agora" value={data.inside.vehicles} />
            <Stat label="Pessoas em vazio sanitário" value={data.inDowntime} />
          </dl>
          <div className="max-w-xs">
            <Select
              label="Período dos gráficos"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
            >
              {DASHBOARD_DAYS.map((value) => (
                <option key={value} value={value}>
                  Últimos {value} dias
                </option>
              ))}
            </Select>
          </div>
          <div className={`space-y-10 ${isPlaceholderData ? 'opacity-60' : ''}`}>
            <DayChart
              rows={data.byDay}
              summary={`${sum(data.byDay, 'entries')} entradas e ${sum(data.byDay, 'blocked')} bloqueios no período`}
            />
            <FarmChart rows={data.byFarm} />
          </div>
        </>
      )}
    </div>
  );
}
