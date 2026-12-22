import type { PersonType } from '@agrosafe/shared';
import { Maximize, Minimize } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, type Attempt, type CurrentUser } from '../../api';
import { Button, Notice, PageHeader, Select } from '../../components/ui';
import { useFarms } from '../../lib/queries';
import { ConfirmStep } from './ConfirmStep';
import { IdentifyStep } from './IdentifyStep';
import { EntryResult, ExitResult } from './ResultStep';

export interface Identified {
  id: string;
  fullName: string;
  type: PersonType;
  /** Comprovante da identificação facial. Ausente quando foi pelo CPF. */
  faceCheckId?: string;
}

type Step =
  | { name: 'identify' }
  | { name: 'confirm'; person: Identified }
  | { name: 'entry'; person: Identified; attempt: Attempt; vehicleId: string | undefined }
  | { name: 'exit'; person: Identified };

const FARM_KEY = 'agrosafe.farm';

function useFullscreen() {
  const container = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const update = () => setActive(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const toggle = () =>
    void (active ? document.exitFullscreen() : container.current?.requestFullscreen());
  return [container, active, toggle] as const;
}

export function Gate({ user }: { user: CurrentUser }) {
  const [farmId, setFarmId] = useState(() => localStorage.getItem(FARM_KEY) ?? '');
  const [step, setStep] = useState<Step>({ name: 'identify' });
  const [served, setServed] = useState(0);
  const [container, isFullscreen, toggleFullscreen] = useFullscreen();
  const farms = useFarms();
  const farm = farms.data?.items.find(({ id }) => id === farmId);

  function chooseFarm(id: string) {
    localStorage.setItem(FARM_KEY, id);
    setFarmId(id);
    setStep({ name: 'identify' });
  }
  function next() {
    setServed(served + 1);
    setStep({ name: 'identify' });
  }

  return (
    <div
      ref={container}
      className={`space-y-6 ${isFullscreen ? 'overflow-y-auto bg-stone-50 p-6 sm:p-10 dark:bg-stone-950' : ''}`}
    >
      <PageHeader title={farm ? `Portaria: ${farm.name}` : 'Portaria'}>
        {document.fullscreenEnabled && (
          <Button variant="secondary" onClick={toggleFullscreen}>
            {isFullscreen ? (
              <Minimize aria-hidden className="size-4" />
            ) : (
              <Maximize aria-hidden className="size-4" />
            )}
            {isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          </Button>
        )}
      </PageHeader>

      {farms.isError && <Notice kind="error">{errorMessage(farms.error)}</Notice>}
      {step.name === 'identify' && farms.data && !(isFullscreen && farm) && (
        <div className="max-w-sm">
          <Select
            label="Granja desta portaria"
            value={farm?.id ?? ''}
            onChange={(event) => chooseFarm(event.target.value)}
          >
            <option value="" disabled>
              Escolha a granja
            </option>
            {farms.data.items.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      )}

      {farm && step.name === 'identify' && (
        <IdentifyStep
          key={served}
          autoStart={served > 0}
          onIdentified={(person) => setStep({ name: 'confirm', person })}
        />
      )}
      {farm && step.name === 'confirm' && (
        <ConfirmStep
          user={user}
          farm={farm}
          person={step.person}
          onEntry={(attempt, vehicleId) =>
            setStep({ name: 'entry', person: step.person, attempt, vehicleId })
          }
          onExit={() => setStep({ name: 'exit', person: step.person })}
          onCancel={next}
        />
      )}
      {farm && step.name === 'entry' && (
        <EntryResult
          user={user}
          attempt={step.attempt}
          input={{ farmId: farm.id, personId: step.person.id, vehicleId: step.vehicleId }}
          onOverride={(attempt) => setStep({ ...step, attempt })}
          onNext={next}
        />
      )}
      {step.name === 'exit' && <ExitResult name={step.person.fullName} onNext={next} />}
    </div>
  );
}
