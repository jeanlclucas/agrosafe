import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { Button, Notice } from '../../components/ui';

export function AnonymizeForm({ id, onDone }: { id: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [confirmed, setConfirmed] = useState(false);
  const anonymize = useMutation({
    mutationFn: () => api.anonymize(id),
    onSuccess: () => {
      // O nome também aparece no histórico e em outras listas
      void queryClient.invalidateQueries();
      onDone();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    anonymize.mutate();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p>Nome, CPF, telefone, função, vínculos e rosto serão apagados.</p>
      <p>
        As visitas continuam no histórico como “Pessoa removida”, para rastrear doenças entre as
        granjas.
      </p>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="size-5 shrink-0 accent-red-700"
        />
        Entendo que não dá para desfazer.
      </label>
      {anonymize.isError && <Notice kind="error">{errorMessage(anonymize.error)}</Notice>}
      <Button type="submit" variant="danger" disabled={!confirmed || anonymize.isPending}>
        Apagar dados pessoais
      </Button>
    </form>
  );
}
