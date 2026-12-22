import { PERSON_TYPE_LABEL } from '@agrosafe/shared';
import { Truck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, type CurrentUser, type InsideItem } from '../api';
import { ExitForm } from '../components/ExitForm';
import { Button, Dialog, Notice, PageHeader, Pagination, Select } from '../components/ui';
import { formatDateTime, formatDuration } from '../lib/format';
import { useFarms, useList, useNow } from '../lib/queries';

const PAGE_SIZE = 20;

type PersonInside = InsideItem & { person: NonNullable<InsideItem['person']> };
const isPerson = (item: InsideItem): item is PersonInside => item.person !== null;

export function Inside({ user }: { user: CurrentUser }) {
  const [farmId, setFarmId] = useState('');
  const [page, setPage] = useState(1);
  const [leaving, setLeaving] = useState<PersonInside>();
  const now = useNow(30_000);
  const farms = useFarms();
  const inside = useList<InsideItem>('access/inside', { farmId, page, pageSize: PAGE_SIZE });

  return (
    <div className="space-y-6">
      <PageHeader title="Dentro agora" />
      <div className="max-w-sm">
        <Select
          label="Granja"
          value={farmId}
          onChange={(event) => {
            setFarmId(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas</option>
          {farms.data?.items.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      </div>

      {inside.isError && <Notice kind="error">{errorMessage(inside.error)}</Notice>}
      {inside.data?.total === 0 && <p role="status">Ninguém dentro no momento.</p>}
      {inside.data && inside.data.total > 0 && (
        <>
          <ul className="divide-y divide-stone-200 dark:divide-stone-800">
            {inside.data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
                {item.person ? (
                  <UserRound aria-hidden className="size-6 shrink-0 text-stone-500" />
                ) : (
                  <Truck aria-hidden className="size-6 shrink-0 text-stone-500" />
                )}
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-medium">
                    {item.person?.fullName ?? `${item.vehicle?.plate}, ${item.vehicle?.model}`}
                  </p>
                  <p className="text-sm text-stone-600 dark:text-stone-400">
                    {item.person ? PERSON_TYPE_LABEL[item.person.type] : 'Veículo'} em{' '}
                    {item.farm.name}
                  </p>
                </div>
                <p className="text-sm">
                  Há {formatDuration(now - new Date(item.enteredAt).getTime())}
                  <span className="block text-stone-600 dark:text-stone-400">
                    desde {formatDateTime(item.enteredAt)}
                  </span>
                </p>
                {isPerson(item) && (
                  <Button variant="secondary" onClick={() => setLeaving(item)}>
                    Registrar saída
                    <span className="sr-only"> de {item.person.fullName}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={inside.data.total}
            onChange={setPage}
          />
          <p className="text-sm text-stone-600 dark:text-stone-400">
            A saída de um veículo é registrada junto com a de quem o dirige.
          </p>
        </>
      )}

      {leaving && (
        <Dialog title={`Saída de ${leaving.person.fullName}`} onClose={() => setLeaving(undefined)}>
          <ExitForm
            user={user}
            farmId={leaving.farm.id}
            personId={leaving.person.id}
            enteredAt={leaving.enteredAt}
            onDone={() => setLeaving(undefined)}
          />
        </Dialog>
      )}
    </div>
  );
}
