import { describe, expect, it } from 'vitest';
import { BlinkDetector, eyeOpenness, positionProblem } from './liveness';

/** Envia uma abertura por quadro, a 20 quadros por segundo, e diz se houve piscada. */
const blinked = (values: number[], frameMs = 50) => {
  const detector = new BlinkDetector();
  return values.some((value, index) => detector.update(value, index * frameMs));
};

describe('BlinkDetector', () => {
  it('reconhece uma piscada, mesmo em quem tem olhos mais fechados', () => {
    expect(blinked([0.3, 0.3, 0.31, 0.3, 0.12, 0.08, 0.2, 0.29])).toBe(true);
    expect(blinked([0.18, 0.18, 0.17, 0.18, 0.06, 0.05, 0.17])).toBe(true);
  });

  it('não aceita uma foto parada, com pequenas variações', () => {
    expect(blinked([0.3, 0.29, 0.31, 0.27, 0.3, 0.26, 0.3, 0.32, 0.28, 0.3])).toBe(false);
  });

  it('não aceita olhos que só fecham ou que demoram a abrir', () => {
    expect(blinked([0.3, 0.3, 0.3, 0.1, 0.1, 0.1])).toBe(false);
    expect(blinked([0.3, 0.3, 0.3, ...Array<number>(25).fill(0.1), 0.3])).toBe(false);
  });
});

describe('eyeOpenness', () => {
  it('não depende da distância até a câmera', () => {
    const mesh = (scale: number) => {
      const points = Array.from({ length: 468 }, (): [number, number] => [0, 0]);
      const eye = (corners: [number, number], lids: [number, number]) => {
        points[corners[1]] = [30 * scale, 0];
        points[lids[0]] = [15 * scale, -5 * scale];
        points[lids[1]] = [15 * scale, 4 * scale];
      };
      eye([33, 133], [159, 145]);
      eye([263, 362], [386, 374]);
      return points;
    };
    expect(eyeOpenness(mesh(1))).toBeCloseTo(0.3);
    expect(eyeOpenness(mesh(3))).toBeCloseTo(0.3);
  });
});

describe('positionProblem', () => {
  const face = (boxRaw: [number, number, number, number], yaw = 0) => ({
    boxRaw,
    rotation: {
      angle: { yaw, pitch: 0, roll: 0 },
      matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1] as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ],
      gaze: { bearing: 0, strength: 0 },
    },
  });
  const centered = face([0.35, 0.25, 0.3, 0.5]);

  it('aceita um único rosto, centralizado e de frente', () => {
    expect(positionProblem([centered])).toBeUndefined();
  });

  it('explica o que ajustar', () => {
    expect(positionProblem([])).toBe('NO_FACE');
    expect(positionProblem([centered, centered])).toBe('MANY_FACES');
    expect(positionProblem([face([0.45, 0.45, 0.1, 0.15])])).toBe('TOO_FAR');
    expect(positionProblem([face([0, 0.25, 0.3, 0.5])])).toBe('OFF_CENTER');
    expect(positionProblem([face([0.35, 0.25, 0.3, 0.5], 0.8)])).toBe('LOOK_AHEAD');
  });
});
