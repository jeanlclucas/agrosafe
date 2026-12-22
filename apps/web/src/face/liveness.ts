import type { FaceResult, Point } from '@vladmandic/human';

const distance = (mesh: Point[], a: number, b: number): number => {
  const [from, to] = [mesh[a], mesh[b]];
  if (!from || !to) throw new Error('Malha facial incompleta');
  return Math.hypot(from[0] - to[0], from[1] - to[1]);
};

/** Abertura média dos olhos: altura entre as pálpebras dividida pela largura do olho. */
export const eyeOpenness = (mesh: Point[]): number =>
  (distance(mesh, 159, 145) / distance(mesh, 33, 133) +
    distance(mesh, 386, 374) / distance(mesh, 263, 362)) /
  2;

const CLOSED = 0.7;
const REOPENED = 0.85;
/** Folga para uma piscada proposital. Mudanças mais lentas costumam ser a cabeça se inclinando. */
const MAX_BLINK_MS = 1000;
const MIN_OPEN_FRAMES = 3;

/**
 * Percebe a sequência aberto, fechado, aberto. Compara com a abertura normal da própria pessoa,
 * porque ela varia muito de um rosto para outro.
 */
export class BlinkDetector {
  #open: number[] = [];
  #closedAt: number | undefined;

  update(openness: number, now: number): boolean {
    const usual = this.#open.reduce((sum, value) => sum + value, 0) / this.#open.length;

    if (this.#closedAt === undefined) {
      if (this.#open.length >= MIN_OPEN_FRAMES && openness < usual * CLOSED) this.#closedAt = now;
      else this.#open = [...this.#open.slice(-9), openness];
      return false;
    }
    if (now - this.#closedAt > MAX_BLINK_MS) {
      this.reset();
      return false;
    }
    return openness > usual * REOPENED;
  }

  reset(): void {
    this.#open = [];
    this.#closedAt = undefined;
  }
}

export type PositionProblem = 'NO_FACE' | 'MANY_FACES' | 'TOO_FAR' | 'OFF_CENTER' | 'LOOK_AHEAD';

const MIN_FACE_HEIGHT = 0.3;
const MAX_OFFSET = 0.22;
const MAX_ANGLE = 0.4;

/** O que impede uma boa captura, ou nada se o rosto está bem posicionado. */
export function positionProblem(
  faces: readonly Pick<FaceResult, 'boxRaw' | 'rotation'>[],
): PositionProblem | undefined {
  const [face, other] = faces;
  if (!face) return 'NO_FACE';
  if (other) return 'MANY_FACES';

  const [x, y, width, height] = face.boxRaw;
  if (height < MIN_FACE_HEIGHT) return 'TOO_FAR';
  const offset = Math.max(Math.abs(x + width / 2 - 0.5), Math.abs(y + height / 2 - 0.5));
  if (offset > MAX_OFFSET) return 'OFF_CENTER';
  const { yaw = 0, pitch = 0 } = face.rotation?.angle ?? {};
  if (Math.abs(yaw) > MAX_ANGLE || Math.abs(pitch) > MAX_ANGLE) return 'LOOK_AHEAD';
  return undefined;
}
