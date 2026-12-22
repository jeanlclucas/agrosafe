import { DECISION_LABEL, DECISIONS } from '@agrosafe/shared';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, CircleX, Download, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { api, errorMessage, type CurrentUser, type HistoryItem } from '../api';
import { Table, type Column } from '../components/Table';
import { Button, Field, Notice, PageHeader, Pagination, Select } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { useDebounced, useFarms, useList } from '../lib/queries';

const PAGE_SIZE = 20;
const DECISION_ICON = {
  ALLOWED: [CircleCheck, 'text-green-700 dark:text-green-500'],
  BLOCKED: [CircleX, 'text-red-700 dark:text-red-400'],
  OVERRIDDEN: [ShieldAlert, 'text-amber-700 dark:text-amber-400'],
} as const;

function DecisionBadge({ decision }: Pick<HistoryItem, 'decision'>) {
  const [Icon, color] = DECISION_ICON[decision];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className={`size-4 shrink-0 ${color}`} />
      {DECISION_LABEL[decision]}
    </span>
  );
}

function reason({ blocks, justification }: HistoryItem): string {
  if (justification) return justification;
  // Pessoa e veículo costumam vir juntos do mesmo lugar, e o motivo sairia repetido
  const subjects = new Map<string, string[]>();
  for (const { subject, releaseAt, originFarm } of blocks) {
    const text = releaseAt
      ? `vazio de ${originFarm.name} até ${formatDateTime(releaseAt)}`
      : `sem saída registrada em ${originFarm.name}`;
    const who = subject === 'PERSON' ? 'pessoa' : 'veículo';
    subjects.set(text, [...(subjects.get(text) ?? []), who]);
  }
  return [...subjects]
    .map(([text, who]) => `${who.join(' e ')}: ${text}`)
    .map((text) => text.charAt(0).toUpperCase() + text.slice(1))
    .join('. ');
}

const columns: Column<HistoryItem>[] = [
  { title: 'Data', render: (row) => formatDateTime(row.attemptedAt) },
  { title: 'Pessoa', render: (row) => row.person.fullName },
  { title: 'Granja', render: (row) => row.farm.name },
  { title: 'Resultado', render: (row) => <DecisionBadge decision={row.decision} /> },
  { title: 'Motivo', render: (row) => reason(row) || '-' },
  { title: 'Veículo', render: (row) => row.vehicle?.plate ?? '-' },
  { title: 'Identificação', render: (row) => (row.faceCheck ? 'Rosto' : 'Manual') },
  {
    title: 'Saída',
    render: ({ stays: [stay] }) =>
      !stay ? '-' : stay.leftAt ? formatDateTime(stay.leftAt) : 'Ainda dentro',
  },
];

const EMPTY = { q: '', farmId: '', decision: '', from: '', to: '' };

export function History({ user }: { user: CurrentUser }) {
  const [form, setForm] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const farms = useFarms();
  const change = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) => {
    setForm({ ...form, [field]: event.target.value });
    setPage(1);
  };

  const { from, to, ...rest } = useDebounced(form);
  const filters = {
    ...rest,
    q: rest.q.trim(),
    // As datas do filtro valem do começo ao fim do dia, no horário do computador
    from: from && new Date(`${from}T00:00`).toISOString(),
    to: to && new Date(`${to}T23:59:59.999`).toISOString(),
  };
  const history = useList<HistoryItem>('access/attempts', {
    ...filters,
    page,
    pageSize: PAGE_SIZE,
  });

  const download = useMutation({
    mutationFn: () => api.exportHistory(filters),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'historico-de-acessos.csv';
      link.click();
      URL.revokeObjectURL(url);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Histórico">
        {user.role !== 'OPERATOR' && (
          <Button
            variant="secondary"
            disabled={download.isPending || !history.data?.total}
            onClick={() => download.mutate()}
          >
            <Download aria-hidden className="size-4" />
            {download.isPending ? 'Gerando…' : 'Exportar CSV'}
          </Button>
        )}
      </PageHeader>
      {download.isError && <Notice kind="error">{errorMessage(download.error)}</Notice>}

      <div role="search" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Pessoa ou placa" type="search" value={form.q} onChange={change('q')} />
        <Select label="Granja" value={form.farmId} onChange={change('farmId')}>
          <option value="">Todas</option>
          {farms.data?.items.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select label="Resultado" value={form.decision} onChange={change('decision')}>
          <option value="">Todos</option>
          {DECISIONS.map((decision) => (
            <option key={decision} value={decision}>
              {DECISION_LABEL[decision]}
            </option>
          ))}
        </Select>
        <Field
          label="De"
          type="date"
          value={form.from}
          max={form.to || undefined}
          onChange={change('from')}
        />
        <Field
          label="Até"
          type="date"
          value={form.to}
          min={form.from || undefined}
          onChange={change('to')}
        />
      </div>

      {history.isPending && <p role="status">Carregando…</p>}
      {history.isError && <Notice kind="error">{errorMessage(history.error)}</Notice>}
      {history.data && (
        <>
          {history.data.total > 0 && (
            <Table
              caption="Tentativas de entrada"
              columns={columns}
              rows={history.data.items}
              stale={history.isPlaceholderData}
            />
          )}
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={history.data.total}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
