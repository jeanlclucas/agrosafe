import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, errorMessage, type CurrentUser, type InsideItem } from '../api';
import { DEMO_JUSTIFICATION_HINT, useDemo } from '../lib/demo';
import { toLocalInput } from '../lib/format';
import { useList } from '../lib/queries';
import { Button, Field, Notice, Select } from './ui';

interface ExitFormProps {
  user: CurrentUser;
  farmId: string;
  personId: string;
  enteredAt: string;
  onDone: () => void;
}

export function ExitForm({ user, farmId, personId, enteredAt, onDone }: ExitFormProps) {
  const queryClient = useQueryClient();
  const isDemo = useDemo();
  const [correcting, setCorrecting] = useState(false);
  const inside = useList<InsideItem>('access/inside', { farmId, pageSize: 100 });
  const vehicles = inside.data?.items.flatMap(({ vehicle }) => vehicle ?? []) ?? [];
  const leave = useMutation({
    mutationFn: api.leave,
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onDone();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const vehicleId = String(data.get('vehicleId') ?? '') || undefined;
    leave.mutate({
      farmId,
      personId,
      vehicleId,
      ...(correcting && {
        correction: {
          leftAt: new Date(String(data.get('leftAt'))).toISOString(),
          justification: String(data.get('justification')),
        },
      }),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {vehicles.length > 0 && (
        <Select label="Saindo com veículo" name="vehicleId">
          <option value="">Sem veículo</option>
          {vehicles.map(({ id, plate, model }) => (
            <option key={id} value={id}>
              {plate}, {model}
            </option>
          ))}
        </Select>
      )}
      {user.role === 'MANAGER' && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={correcting}
            onChange={(event) => setCorrecting(event.target.checked)}
            className="size-5 shrink-0 accent-green-700"
          />
          A saída foi antes e não foi registrada
        </label>
      )}
      {correcting && (
        <>
          <Field
            label="Horário real da saída"
            name="leftAt"
            type="datetime-local"
            min={toLocalInput(new Date(enteredAt))}
            max={toLocalInput(new Date())}
            required
          />
          <Field
            label="Justificativa"
            name="justification"
            minLength={10}
            maxLength={500}
            hint={isDemo ? DEMO_JUSTIFICATION_HINT : 'Fica registrada na auditoria.'}
            required
          />
        </>
      )}
      {leave.isError && <Notice kind="error">{errorMessage(leave.error)}</Notice>}
      <Button type="submit" size="large" className="w-full" disabled={leave.isPending}>
        Registrar saída
      </Button>
    </form>
  );
}
