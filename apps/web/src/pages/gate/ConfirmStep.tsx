import { PERSON_TYPE_LABEL } from '@agrosafe/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ScanFace } from 'lucide-react';
import { useState } from 'react';
import {
  api,
  errorMessage,
  type Attempt,
  type CurrentUser,
  type Farm,
  type Vehicle,
} from '../../api';
import { ExitForm } from '../../components/ExitForm';
import { Button, Field, Notice, Select } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { useDebounced, useList } from '../../lib/queries';
import type { Identified } from './Gate';

interface ConfirmStepProps {
  user: CurrentUser;
  farm: Farm;
  person: Identified;
  onEntry: (attempt: Attempt, vehicleId: string | undefined) => void;
  onExit: () => void;
  onCancel: () => void;
}

function VehiclePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [text, setText] = useState('');
  const q = useDebounced(text.trim());
  const { data } = useList<Vehicle>('vehicles', { q, active: true, pageSize: 50 });
  const vehicles = data?.items ?? [];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Buscar veículo"
        type="search"
        placeholder="Placa ou modelo"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange('');
        }}
      />
      <Select
        label="Veículo"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        hint={q && !vehicles.length ? 'Nenhum veículo encontrado.' : undefined}
      >
        <option value="">Sem veículo</option>
        {vehicles.map(({ id, plate, model }) => (
          <option key={id} value={id}>
            {plate}, {model}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function ConfirmStep({ user, farm, person, onEntry, onExit, onCancel }: ConfirmStepProps) {
  const queryClient = useQueryClient();
  const [vehicleId, setVehicleId] = useState('');
  const situation = useQuery({
    queryKey: ['situation', person.id],
    queryFn: () => api.situation(person.id),
    // Uma situação antiga ofereceria entrada a quem já entrou
    gcTime: 0,
  });
  const enter = useMutation({
    mutationFn: api.enter,
    onSuccess: (attempt) => {
      void queryClient.invalidateQueries();
      onEntry(attempt, vehicleId || undefined);
    },
  });
  const stay = situation.data?.person;
  const isHere = stay?.farm.id === farm.id;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h2 className="text-3xl font-semibold tracking-tight">{person.fullName}</h2>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-600 dark:text-stone-300">
          {PERSON_TYPE_LABEL[person.type]}
          {person.faceCheckId && (
            <span className="flex items-center gap-1.5">
              <ScanFace aria-hidden className="size-5" />
              Reconhecido pelo rosto
            </span>
          )}
        </p>
      </div>

      {situation.isPending && <p role="status">Consultando a situação…</p>}
      {situation.isError && <Notice kind="error">{errorMessage(situation.error)}</Notice>}
      {isHere && (
        <>
          <p>Está nesta granja desde {formatDateTime(stay.enteredAt)}.</p>
          <ExitForm
            user={user}
            farmId={farm.id}
            personId={person.id}
            enteredAt={stay.enteredAt}
            onDone={onExit}
          />
        </>
      )}
      {situation.isSuccess && !isHere && (
        <>
          {stay && (
            <Notice kind="warning">
              Ainda consta dentro de {stay.farm.name}, desde {formatDateTime(stay.enteredAt)}. A
              saída de lá precisa ser registrada antes.
            </Notice>
          )}
          <VehiclePicker value={vehicleId} onChange={setVehicleId} />
          {enter.isError && <Notice kind="error">{errorMessage(enter.error)}</Notice>}
          <Button
            size="large"
            className="w-full"
            disabled={enter.isPending}
            onClick={() =>
              enter.mutate({
                farmId: farm.id,
                personId: person.id,
                vehicleId: vehicleId || undefined,
                faceCheckId: person.faceCheckId,
              })
            }
          >
            {enter.isPending ? 'Verificando…' : 'Verificar e registrar entrada'}
          </Button>
        </>
      )}
      <Button variant="secondary" className="w-full" onClick={onCancel}>
        Não é esta pessoa
      </Button>
    </div>
  );
}
