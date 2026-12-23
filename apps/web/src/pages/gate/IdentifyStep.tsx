import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { FaceCamera } from '../../components/FaceCamera';
import { Button, Field, Notice } from '../../components/ui';
import { DEMO_PEOPLE, useDemo } from '../../lib/demo';
import { mergeSamples } from '../../face/merge';
import type { Identified } from './Gate';

interface IdentifyStepProps {
  autoStart: boolean;
  onIdentified: (person: Identified) => void;
}

function CpfForm({ onIdentified }: Pick<IdentifyStepProps, 'onIdentified'>) {
  const lookup = useMutation({ mutationFn: api.personByCpf, onSuccess: onIdentified });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    lookup.mutate(String(new FormData(event.currentTarget).get('cpf')));
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-semibold">Sem reconhecimento facial</h2>
      <Field
        label="CPF"
        name="cpf"
        inputMode="numeric"
        autoComplete="off"
        placeholder="000.000.000-00"
        required
      />
      <Button
        type="submit"
        variant="secondary"
        size="large"
        className="w-full"
        disabled={lookup.isPending}
      >
        Buscar pelo CPF
      </Button>
      {lookup.isError && <Notice kind="error">{errorMessage(lookup.error)}</Notice>}
    </form>
  );
}

/** No lugar da câmera, pessoas prontas para experimentar cada resultado. */
function DemoPeople({ onIdentified }: Pick<IdentifyStepProps, 'onIdentified'>) {
  const lookup = useMutation({ mutationFn: api.personByCpf, onSuccess: onIdentified });
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Escolha quem está chegando</h2>
      <ul className="space-y-3">
        {DEMO_PEOPLE.map(({ name, cpf, hint }) => (
          <li key={cpf}>
            <Button
              variant="secondary"
              size="large"
              className="w-full flex-col items-start gap-0! py-3 text-left"
              disabled={lookup.isPending}
              onClick={() => lookup.mutate(cpf)}
            >
              {name}
              <span className="text-sm font-normal text-stone-600 dark:text-stone-300">{hint}</span>
            </Button>
          </li>
        ))}
      </ul>
      {lookup.isError && <Notice kind="error">{errorMessage(lookup.error)}</Notice>}
      <p className="text-sm text-stone-600 dark:text-stone-400">
        No sistema completo, a pessoa é reconhecida pela câmera.
      </p>
    </section>
  );
}

export function IdentifyStep({ autoStart, onIdentified }: IdentifyStepProps) {
  const [attempt, setAttempt] = useState(0);
  const identify = useMutation({
    mutationFn: (samples: number[][]) => api.identifyFace(mergeSamples(samples)),
    onSuccess: ({ person, checkId }) => {
      if (person) onIdentified({ ...person, faceCheckId: checkId });
    },
  });
  const { data } = identify;
  const isDemo = useDemo();

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
      <div className="space-y-4">
        {isDemo ? (
          <DemoPeople onIdentified={onIdentified} />
        ) : identify.isIdle ? (
          <FaceCamera
            key={attempt}
            autoStart={autoStart || attempt > 0}
            onCapture={identify.mutate}
          />
        ) : (
          <>
            {identify.isPending && <p role="status">Comparando com os cadastros…</p>}
            {identify.isError && <Notice kind="error">{errorMessage(identify.error)}</Notice>}
            {data && !data.person && (
              <Notice kind="warning">
                {data.result === 'AMBIGUOUS'
                  ? 'Mais de um cadastro se parece com este rosto. Confirme pelo CPF.'
                  : 'Rosto não reconhecido. Tente de novo ou use o CPF.'}
              </Notice>
            )}
            {!identify.isPending && !data?.person && (
              <Button
                size="large"
                onClick={() => {
                  identify.reset();
                  setAttempt(attempt + 1);
                }}
              >
                Tentar de novo
              </Button>
            )}
          </>
        )}
      </div>
      <CpfForm onIdentified={onIdentified} />
    </div>
  );
}
