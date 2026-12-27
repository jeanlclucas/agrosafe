import { checkSanitaryDowntime } from '@agrosafe/shared';
import { useEffect, useState } from 'react';
import { Brand } from '../components/Brand';
import { Button, Notice } from '../components/ui';
import { formatDuration } from '../lib/format';

const HOUR = 60 * 60 * 1000;
const REQUIRED_HOURS = 72;

/** A regra sanitária do sistema, calculada no navegador enquanto o servidor não responde. */
function RuleExample({ onExplore }: { onExplore: () => void }) {
  const [hours, setHours] = useState(24);
  const now = new Date(hours * HOUR);
  const check = checkSanitaryDowntime({
    stays: [{ farmId: 'origem', leftAt: new Date(0) }],
    destinationFarmId: 'destino',
    requiredHours: REQUIRED_HOURS,
    now,
  });

  return (
    <section
      aria-labelledby="regra"
      className="space-y-4 rounded-xl border border-stone-300 p-5 dark:border-stone-700"
    >
      <h2 id="regra" className="text-lg font-semibold">
        Enquanto isso, teste a regra
      </h2>
      <p className="text-stone-600 dark:text-stone-300">
        Quem esteve em uma granja precisa esperar antes de entrar em outra, para não levar doenças
        de um plantel para o outro. Neste exemplo, a granja de destino pede {REQUIRED_HOURS} horas.
      </p>
      <label className="block space-y-2">
        <span className="block font-medium">Saiu da outra granja há {hours} horas</span>
        <input
          type="range"
          min={0}
          max={96}
          step={4}
          value={hours}
          aria-valuetext={`${hours} horas`}
          onChange={(event) => {
            setHours(Number(event.target.value));
            onExplore();
          }}
          className="h-11 w-full accent-green-700"
        />
      </label>
      <p
        role="status"
        className={`rounded-lg p-4 text-center text-white ${check.allowed ? 'bg-green-800' : 'bg-red-800'}`}
      >
        <strong className="block text-2xl">{check.allowed ? 'LIBERADO' : 'BLOQUEADO'}</strong>
        {!check.allowed && 'releaseAt' in check
          ? `Pode entrar em ${formatDuration(check.releaseAt.getTime() - now.getTime())}.`
          : 'Já cumpriu o prazo.'}
      </p>
    </section>
  );
}

interface WaitingProps {
  /** O servidor já respondeu, mas a pessoa estava usando o exemplo. */
  ready: boolean;
  onExplore: () => void;
  onContinue: () => void;
}

/** Espera pelo servidor. O gratuito, da demonstração, desliga sem uso e demora a voltar. */
export function Waiting({ ready, onExplore, onContinue }: WaitingProps) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (ready) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [ready]);

  // Com o servidor ligado a resposta vem antes disso, e a tela não pisca
  if (seconds < 1 && !ready) {
    return (
      <p role="status" className="p-6">
        Carregando…
      </p>
    );
  }
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-md space-y-5">
        <Brand />
        {ready ? (
          <>
            <Notice kind="success">O servidor está pronto.</Notice>
            <Button size="large" className="w-full" onClick={onContinue}>
              Continuar
            </Button>
          </>
        ) : (
          <Notice kind="warning">
            O servidor está iniciando. Isso pode levar cerca de um minuto, e a página continua
            sozinha.
            <span aria-hidden className="mt-1 block font-medium tabular-nums">
              Esperando há {seconds} s
            </span>
          </Notice>
        )}
        <RuleExample onExplore={onExplore} />
      </div>
    </main>
  );
}
