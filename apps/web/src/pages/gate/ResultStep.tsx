import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, OctagonX } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { api, errorMessage, type Attempt, type CurrentUser } from '../../api';
import { Button, Field, Notice } from '../../components/ui';
import { DEMO_JUSTIFICATION_HINT, useDemo } from '../../lib/demo';
import { formatCountdown, formatDateTime } from '../../lib/format';
import { useNow } from '../../lib/queries';

function Banner({
  allowed,
  title,
  children,
}: {
  allowed: boolean;
  title: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Leva o foco ao resultado, para que o leitor de tela o anuncie
  useEffect(() => heading.current?.focus(), []);
  const Icon = allowed ? CircleCheck : OctagonX;

  return (
    <div
      className={`space-y-4 rounded-2xl p-6 text-center text-white sm:p-10 ${allowed ? 'bg-green-800' : 'bg-red-800'}`}
    >
      <Icon aria-hidden className="mx-auto size-20" />
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-4xl font-bold tracking-tight outline-none sm:text-6xl"
      >
        {title}
      </h2>
      <div className="text-xl">{children}</div>
    </div>
  );
}

function BlockReason({ block }: { block: Attempt['blocks'][number] }) {
  const now = useNow(1000);
  const who = block.subject === 'PERSON' ? 'A pessoa' : 'O veículo';
  const origin = block.originFarm.name;

  if (!block.releaseAt) {
    return (
      <p>
        {who} ainda consta dentro de {origin}. Registre a saída de lá primeiro.
      </p>
    );
  }
  return (
    <div className="space-y-1">
      <p>
        {who} esteve em {origin}. Pode entrar a partir de {formatDateTime(block.releaseAt)}.
      </p>
      <p aria-hidden className="text-4xl font-semibold tabular-nums sm:text-5xl">
        {formatCountdown(new Date(block.releaseAt).getTime() - now)}
      </p>
    </div>
  );
}

function OverrideForm({
  input,
  onDone,
}: {
  input: { farmId: string; personId: string; vehicleId?: string };
  onDone: (attempt: Attempt) => void;
}) {
  const queryClient = useQueryClient();
  const isDemo = useDemo();
  const override = useMutation({
    mutationFn: (justification: string) => api.enter({ ...input, override: { justification } }),
    onSuccess: (attempt) => {
      void queryClient.invalidateQueries();
      onDone(attempt);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    override.mutate(String(new FormData(event.currentTarget).get('justification')));
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-xl border border-stone-300 p-5 dark:border-stone-700"
    >
      <h3 className="text-lg font-semibold">Liberar mesmo assim</h3>
      <Field
        label="Justificativa"
        name="justification"
        minLength={10}
        maxLength={500}
        hint={
          isDemo ? DEMO_JUSTIFICATION_HINT : 'Fica no histórico e na auditoria, com o seu nome.'
        }
        required
      />
      {override.isError && <Notice kind="error">{errorMessage(override.error)}</Notice>}
      <Button type="submit" variant="danger" disabled={override.isPending}>
        Liberar entrada
      </Button>
    </form>
  );
}

interface EntryResultProps {
  user: CurrentUser;
  attempt: Attempt;
  input: { farmId: string; personId: string; vehicleId?: string };
  onOverride: (attempt: Attempt) => void;
  onNext: () => void;
}

export function EntryResult({ user, attempt, input, onOverride, onNext }: EntryResultProps) {
  const allowed = attempt.decision !== 'BLOCKED';
  const canOverride =
    !allowed && user.role === 'MANAGER' && attempt.blocks.every(({ releaseAt }) => releaseAt);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Banner key={attempt.id} allowed={allowed} title={allowed ? 'LIBERADO' : 'BLOQUEADO'}>
        <p className="font-semibold">
          {attempt.person.fullName}
          {attempt.vehicle && `, veículo ${attempt.vehicle.plate}`}
        </p>
        {attempt.decision === 'OVERRIDDEN' && <p>Entrada liberada por gestor.</p>}
        {!allowed && (
          <div className="mt-4 space-y-5">
            {attempt.blocks.map((block) => (
              <BlockReason key={block.subject} block={block} />
            ))}
          </div>
        )}
      </Banner>
      <Button size="large" className="w-full" onClick={onNext}>
        Próxima pessoa
      </Button>
      {canOverride && <OverrideForm input={input} onDone={onOverride} />}
    </div>
  );
}

export function ExitResult({ name, onNext }: { name: string; onNext: () => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Banner allowed title="SAÍDA REGISTRADA">
        <p className="font-semibold">{name}</p>
        <p>O prazo de vazio para outras granjas começou a contar.</p>
      </Banner>
      <Button size="large" className="w-full" onClick={onNext}>
        Próxima pessoa
      </Button>
    </div>
  );
}
