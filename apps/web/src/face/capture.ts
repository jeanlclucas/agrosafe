import { FACE_SAMPLES, isSamePerson } from '@agrosafe/shared';
import type { FaceEngine } from './engine';
import { BlinkDetector, eyeOpenness, positionProblem, type PositionProblem } from './liveness';

export type CaptureStep = PositionProblem | 'BLINK' | 'HOLD_STILL';

const SAMPLE_INTERVAL_MS = 200;
const TIMEOUT_MS = 40_000;
/** Notas de 0 a 1 dos modelos que procuram sinais de foto impressa ou de tela. */
const MIN_REAL_SCORE = 0.3;

export class CaptureTimeoutError extends Error {
  override name = 'CaptureTimeoutError';
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Copia o quadro atual, para que detecção e assinatura usem exatamente a mesma imagem. */
function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')!.drawImage(video, 0, 0);
}

/**
 * Conduz a prova de vida e devolve as assinaturas do rosto. Se o rosto sair do quadro ou mudar no
 * meio, tudo recomeça: quem piscou precisa ser quem é capturado.
 */
export async function captureFace(
  engine: FaceEngine,
  video: HTMLVideoElement,
  onStep: (step: CaptureStep) => void,
  signal: AbortSignal,
): Promise<number[][]> {
  const canvas = document.createElement('canvas');
  const blink = new BlinkDetector();
  const startedAt = performance.now();
  let before: number[] | undefined;
  let blinked = false;
  let samples: number[][] = [];
  let scores: number[] = [];
  let lastSampleAt = 0;

  const restart = () => {
    blink.reset();
    before = undefined;
    blinked = false;
    samples = [];
    scores = [];
  };

  for (;;) {
    await new Promise(requestAnimationFrame);
    signal.throwIfAborted();
    const now = performance.now();
    if (now - startedAt > TIMEOUT_MS) throw new CaptureTimeoutError();
    if (!video.videoWidth) continue;

    grabFrame(video, canvas);
    const faces = await engine.detect(canvas);
    signal.throwIfAborted();

    const problem = positionProblem(faces);
    const face = faces[0];
    if (problem || !face) {
      onStep(problem ?? 'NO_FACE');
      restart();
      continue;
    }
    scores.push(Math.min(face.real ?? 0, face.live ?? 0));

    if (!blinked) {
      before ??= await engine.describe(canvas, face);
      blinked = blink.update(eyeOpenness(face.mesh), now);
      onStep(blinked ? 'HOLD_STILL' : 'BLINK');
      continue;
    }

    if (now - lastSampleAt < SAMPLE_INTERVAL_MS) continue;
    lastSampleAt = now;
    const sample = await engine.describe(canvas, face);
    if (!before || !isSamePerson(before, sample) || average(scores) < MIN_REAL_SCORE) {
      restart();
      continue;
    }
    samples.push(sample);
    if (samples.length === FACE_SAMPLES) return samples;
  }
}
