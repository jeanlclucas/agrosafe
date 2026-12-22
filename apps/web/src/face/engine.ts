import { Human, type FaceResult } from '@vladmandic/human';
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { FACE_SIZE, REFERENCE_POINTS, similarityTransform, type Point } from './alignment';

export type FrameSource = HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

export interface FaceEngine {
  /** Procura rostos no quadro e devolve a malha de pontos de cada um. */
  detect(frame: FrameSource): Promise<FaceResult[]>;
  /** Gera a assinatura numérica de um rosto encontrado no mesmo quadro. */
  describe(frame: FrameSource, face: FaceResult): Promise<number[]>;
}

/** Pontos da malha facial equivalentes aos cinco de referência do SFace. */
function fivePoints({ mesh }: FaceResult): Point[] {
  const average = (...indexes: number[]): Point => {
    const points = indexes.map((index) => {
      const point = mesh[index];
      if (!point) throw new Error('Malha facial incompleta');
      return point;
    });
    return [
      points.reduce((sum, [x]) => sum + x, 0) / points.length,
      points.reduce((sum, [, y]) => sum + y, 0) / points.length,
    ];
  };
  return [average(33, 133), average(263, 362), average(1), average(61), average(291)];
}

async function createEngine(): Promise<FaceEngine> {
  ort.env.wasm.wasmPaths = { wasm: wasmUrl };
  ort.env.wasm.numThreads = 1;
  // O SFace gera dezenas de avisos de otimização que não afetam o resultado
  ort.env.logLevel = 'error';

  const human = new Human({
    modelBasePath: '/models/human/',
    debug: false,
    // Sem reaproveitar quadros parecidos: uma piscada dura poucos quadros
    cacheSensitivity: 0,
    filter: { enabled: false },
    gesture: { enabled: false },
    body: { enabled: false },
    hand: { enabled: false },
    object: { enabled: false },
    face: {
      detector: { rotation: true, maxDetected: 2, minConfidence: 0.5 },
      iris: { enabled: true },
      emotion: { enabled: false },
      description: { enabled: false },
      antispoof: { enabled: true, skipFrames: 0, skipTime: 0 },
      liveness: { enabled: true, skipFrames: 0, skipTime: 0 },
    },
  });

  const [session] = await Promise.all([
    ort.InferenceSession.create('/models/face_recognition_sface_2021dec.onnx', {
      executionProviders: ['wasm'],
      logSeverityLevel: 3,
    }),
    human.load(),
  ]);
  const inputName = session.inputNames[0]!;
  const outputName = session.outputNames[0]!;

  const crop = new OffscreenCanvas(FACE_SIZE, FACE_SIZE);
  const context = crop.getContext('2d', { willReadFrequently: true })!;

  return {
    async detect(frame) {
      const { face, error } = await human.detect(frame);
      if (error) throw new Error(error);
      return face;
    },

    async describe(frame, face) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
      context.setTransform(...similarityTransform(fivePoints(face), REFERENCE_POINTS));
      context.drawImage(frame, 0, 0);
      const { data } = context.getImageData(0, 0, FACE_SIZE, FACE_SIZE);

      // O modelo recebe os canais separados (RGB), com valores de 0 a 255
      const area = FACE_SIZE * FACE_SIZE;
      const pixels = new Float32Array(3 * area);
      for (let i = 0; i < area; i++) {
        for (let channel = 0; channel < 3; channel++) {
          pixels[channel * area + i] = data[i * 4 + channel]!;
        }
      }
      const input = new ort.Tensor('float32', pixels, [1, 3, FACE_SIZE, FACE_SIZE]);
      const output = await session.run({ [inputName]: input });
      const raw = (await output[outputName]!.getData()) as Float32Array;
      const length = Math.hypot(...raw);
      return Array.from(raw, (value) => value / length);
    },
  };
}

let engine: Promise<FaceEngine> | undefined;

/** Carrega os modelos uma única vez. Se falhar, a próxima chamada tenta de novo. */
export function loadFaceEngine(): Promise<FaceEngine> {
  engine ??= createEngine().catch((error: unknown) => {
    engine = undefined;
    throw error;
  });
  return engine;
}
