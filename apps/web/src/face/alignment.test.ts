import { describe, expect, it } from 'vitest';
import { REFERENCE_POINTS, similarityTransform, type Point, type Transform } from './alignment';

const apply = ([a, b, c, d, e, f]: Transform, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];

describe('similarityTransform', () => {
  it('desfaz rotação, escala e deslocamento do rosto', () => {
    const angle = 0.4;
    const moved = REFERENCE_POINTS.map(([x, y]): Point => [
      3 * (x * Math.cos(angle) - y * Math.sin(angle)) + 200,
      3 * (x * Math.sin(angle) + y * Math.cos(angle)) + 80,
    ]);
    const transform = similarityTransform(moved, REFERENCE_POINTS);
    moved.forEach((point, index) => {
      const [x, y] = apply(transform, point);
      expect(x).toBeCloseTo(REFERENCE_POINTS[index]![0]);
      expect(y).toBeCloseTo(REFERENCE_POINTS[index]![1]);
    });
  });

  it('recusa pontos que não definem um rosto', () => {
    const same = REFERENCE_POINTS.map((): Point => [1, 1]);
    expect(() => similarityTransform(same, REFERENCE_POINTS)).toThrow();
  });
});
