import { Camera, LoaderCircle } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CaptureStep } from '../face/capture';
import { Button, Notice } from './ui';

const STEP_TEXT: Record<CaptureStep, string> = {
  NO_FACE: 'Fique de frente para a câmera',
  MANY_FACES: 'Só uma pessoa por vez',
  TOO_FAR: 'Chegue mais perto',
  OFF_CENTER: 'Centralize o rosto',
  LOOK_AHEAD: 'Olhe para a frente',
  BLINK: 'Agora pisque os olhos',
  HOLD_STILL: 'Ótimo! Fique parado um instante',
};

function failureMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'CaptureTimeoutError') {
    return 'O tempo acabou. Procure um lugar iluminado e tente de novo.';
  }
  if (name === 'NotAllowedError') return 'O navegador não tem permissão para usar a câmera.';
  if (name === 'NotFoundError') return 'Nenhuma câmera foi encontrada.';
  if (name === 'NotReadableError') return 'A câmera está em uso por outro programa.';
  return 'Não foi possível iniciar o reconhecimento. Tente de novo.';
}

type Status =
  | { name: 'idle' }
  | { name: 'loading' }
  | { name: 'running'; step: CaptureStep }
  | { name: 'done' }
  | { name: 'failed'; message: string };

interface FaceCameraProps {
  /** Abre a câmera sem esperar o clique, para atender uma pessoa depois da outra. */
  autoStart?: boolean;
  /** Recebe as assinaturas do rosto. As imagens não saem deste componente. */
  onCapture: (samples: number[][]) => void;
}

export function FaceCamera({ autoStart = false, onCapture }: FaceCameraProps) {
  const [attempt, setAttempt] = useState(autoStart ? 1 : 0);
  const [status, setStatus] = useState<Status>(autoStart ? { name: 'loading' } : { name: 'idle' });
  const video = useRef<HTMLVideoElement>(null);
  const finish = useEffectEvent(onCapture);

  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function run() {
      let stream: MediaStream | undefined;
      try {
        if (!navigator.mediaDevices) throw new Error('A câmera exige HTTPS ou localhost');
        // Os modelos só são baixados quando alguém abre a câmera
        const loading = Promise.all([import('../face/engine'), import('../face/capture')]);
        // Se a câmera falhar antes, a falha no download não pode ficar sem tratamento
        loading.catch(() => undefined);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        });
        signal.throwIfAborted();
        const element = video.current!;
        element.srcObject = stream;
        await element.play();

        const [{ loadFaceEngine }, { captureFace }] = await loading;
        const engine = await loadFaceEngine();
        signal.throwIfAborted();
        const samples = await captureFace(
          engine,
          element,
          (step) => setStatus({ name: 'running', step }),
          signal,
        );
        setStatus({ name: 'done' });
        finish(samples);
      } catch (error) {
        if (signal.aborted) return;
        console.error(error);
        setStatus({ name: 'failed', message: failureMessage(error) });
      } finally {
        stream?.getTracks().forEach((track) => track.stop());
      }
    }

    void run();
    return () => controller.abort();
  }, [attempt]);

  function start() {
    setStatus({ name: 'loading' });
    setAttempt(attempt + 1);
  }

  const active = status.name === 'loading' || status.name === 'running';
  const ready = status.name === 'running' && ['BLINK', 'HOLD_STILL'].includes(status.step);

  return (
    <div className="space-y-4">
      <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-stone-900">
        <video
          ref={video}
          muted
          playsInline
          aria-label="Imagem da câmera"
          className={`size-full -scale-x-100 object-cover ${active ? '' : 'invisible'}`}
        />
        {active ? (
          <>
            <div
              aria-hidden
              className={`absolute top-1/2 left-1/2 h-4/5 -translate-1/2 rounded-[50%] border-4 transition-colors aspect-3/4 ${ready ? 'border-green-400' : 'border-white/60'}`}
            />
            <p
              role="status"
              className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/70 p-3 text-center text-lg font-medium text-white"
            >
              {status.name === 'running' ? (
                STEP_TEXT[status.step]
              ) : (
                <>
                  <LoaderCircle aria-hidden className="size-5 motion-safe:animate-spin" />
                  Preparando a câmera…
                </>
              )}
            </p>
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <Button onClick={start}>
              <Camera aria-hidden className="size-5" />
              {status.name === 'idle' ? 'Abrir câmera' : 'Tentar de novo'}
            </Button>
          </div>
        )}
      </div>
      {status.name === 'failed' && <Notice kind="error">{status.message}</Notice>}
    </div>
  );
}
