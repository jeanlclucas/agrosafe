import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { api, errorMessage, type CurrentUser } from '../../api';
import { Table, type Column } from '../../components/Table';
import { Button, Dialog, Field, Notice, PageHeader, Pagination, Select } from '../../components/ui';
import { useDemo } from '../../lib/demo';
import { useDebounced, useList } from '../../lib/queries';
import { AnonymizeForm } from './AnonymizeForm';
import { PersonFace } from './PersonFace';
import { RecordForm } from './RecordForm';
import { PEOPLE, RESOURCES, type Resource, type Row } from './resources';

const PAGE_SIZE = 20;

type Open = { name: 'create' } | { name: 'edit' | 'face' | 'anonymize'; row: Row };

/** A lista traz o CPF mascarado; para editar uma pessoa é preciso buscar o cadastro completo. */
function EditPerson({ id, onDone }: { id: string; onDone: () => void }) {
  const { data, isError, error } = useQuery({
    queryKey: ['person', id],
    queryFn: () => api.person(id),
  });
  if (isError) return <Notice kind="error">{errorMessage(error)}</Notice>;
  if (!data) return <p role="status">Carregando…</p>;
  return <RecordForm resource={PEOPLE} row={{ ...data }} onDone={onDone} />;
}

function ResourceList({ resource, user }: { resource: Resource; user: CurrentUser }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [active, setActive] = useState('true');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>();
  const q = useDebounced(text.trim());
  const list = useList<Row>(resource.path, { q, active, page, pageSize: PAGE_SIZE });
  const toggle = useMutation({
    mutationFn: (row: Row) => api.update(resource.path, row.id, { active: !row.active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['list'] }),
  });

  const isDemo = useDemo();
  const isOperator = user.role === 'OPERATOR';
  const isPeople = resource === PEOPLE;
  const canCreate = !isDemo && (!isOperator || ['people', 'vehicles'].includes(resource.path));
  const close = () => setOpen(undefined);

  const actions: Column<Row> = {
    title: 'Ações',
    render: (row) => (
      <span className="flex flex-wrap justify-end gap-2 md:justify-start">
        {isPeople && row.active && (
          <Button variant="secondary" onClick={() => setOpen({ name: 'face', row })}>
            Rosto<span className="sr-only"> de {resource.name(row)}</span>
          </Button>
        )}
        {!isOperator && !row.anonymizedAt && (
          <>
            <Button variant="secondary" onClick={() => setOpen({ name: 'edit', row })}>
              Editar<span className="sr-only"> {resource.name(row)}</span>
            </Button>
            {row.id !== user.id && (
              <Button
                variant="secondary"
                disabled={toggle.isPending}
                onClick={() => toggle.mutate(row)}
              >
                {row.active ? 'Desativar' : 'Reativar'}
                <span className="sr-only"> {resource.name(row)}</span>
              </Button>
            )}
            {isPeople && !row.active && user.role === 'ADMIN' && (
              <Button variant="danger" onClick={() => setOpen({ name: 'anonymize', row })}>
                Apagar dados
                <span className="sr-only"> de {resource.name(row)}</span>
              </Button>
            )}
          </>
        )}
      </span>
    ),
  };
  const hasActions = !isDemo && (isPeople || !isOperator);
  const columns = hasActions ? [...resource.columns, actions] : resource.columns;

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <Field
            label={resource.search}
            type="search"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="w-40">
          <Select
            label="Situação"
            value={active}
            onChange={(event) => {
              setActive(event.target.value);
              setPage(1);
            }}
          >
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </Select>
        </div>
        {canCreate && (
          <Button onClick={() => setOpen({ name: 'create' })}>
            <Plus aria-hidden className="size-4" />
            Cadastrar {resource.singular}
          </Button>
        )}
      </div>

      {toggle.isError && <Notice kind="error">{errorMessage(toggle.error)}</Notice>}
      {list.isPending && <p role="status">Carregando…</p>}
      {list.isError && <Notice kind="error">{errorMessage(list.error)}</Notice>}
      {list.data && (
        <>
          {list.data.total > 0 && (
            <Table
              caption={resource.title}
              columns={columns}
              rows={list.data.items}
              stale={list.isPlaceholderData}
            />
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}

      {open?.name === 'create' && (
        <Dialog title={`Cadastrar ${resource.singular}`} onClose={close}>
          <RecordForm resource={resource} onDone={close} />
        </Dialog>
      )}
      {open?.name === 'edit' && (
        <Dialog title={`Editar ${resource.name(open.row)}`} onClose={close}>
          {isPeople ? (
            <EditPerson id={open.row.id} onDone={close} />
          ) : (
            <RecordForm resource={resource} row={open.row} onDone={close} />
          )}
        </Dialog>
      )}
      {open?.name === 'anonymize' && (
        <Dialog title={`Apagar os dados de ${resource.name(open.row)}`} onClose={close}>
          <AnonymizeForm id={open.row.id} onDone={close} />
        </Dialog>
      )}
      {open?.name === 'face' && (
        <Dialog title={`Rosto de ${resource.name(open.row)}`} onClose={close}>
          <PersonFace id={open.row.id} user={user} />
        </Dialog>
      )}
    </>
  );
}

export function Registers({ user }: { user: CurrentUser }) {
  const { path } = useParams();
  const available = RESOURCES.filter((item) => item.path !== 'users' || user.role === 'ADMIN');
  const resource = available.find((item) => item.path === path);
  if (!resource) return <Navigate to="/cadastros/people" replace />;

  return (
    <div className="space-y-6">
      <PageHeader title="Cadastros" />
      <nav
        aria-label="Tipos de cadastro"
        className="flex flex-wrap gap-x-1 border-b border-stone-200 dark:border-stone-800"
      >
        {available.map((item) => (
          <NavLink
            key={item.path}
            to={`/cadastros/${item.path}`}
            className="-mb-px inline-flex min-h-11 items-center border-b-2 border-transparent px-3 font-medium hover:border-stone-400 focus-visible:outline-2 focus-visible:outline-green-600 aria-[current=page]:border-green-700 dark:aria-[current=page]:border-green-500"
          >
            {item.title}
          </NavLink>
        ))}
      </nav>
      <ResourceList key={resource.path} resource={resource} user={user} />
    </div>
  );
}
