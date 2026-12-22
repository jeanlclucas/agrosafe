import { describe, expect, it } from 'vitest';
import { compareVectors, FACE_MARGIN, FACE_THRESHOLD, pickMatch } from './face';

describe('compareVectors', () => {
  it('vai de 1, para assinaturas iguais, a 0, para as que não têm nada em comum', () => {
    expect(compareVectors([0.6, 0.8], [0.6, 0.8])).toBeCloseTo(1);
    expect(compareVectors([1, 0], [0, 1])).toBe(0);
  });

  it('recusa tamanhos diferentes', () => {
    expect(() => compareVectors([1], [1, 0])).toThrow();
  });
});

describe('pickMatch', () => {
  const candidate = (personId: string, similarity: number) => ({ personId, similarity });

  it('escolhe a pessoa mais parecida, em qualquer ordem', () => {
    expect(pickMatch([candidate('a', 0.1), candidate('b', 0.8)])).toEqual({
      result: 'MATCH',
      personId: 'b',
      similarity: 0.8,
    });
  });

  it('não reconhece ninguém abaixo do mínimo ou sem cadastros', () => {
    expect(pickMatch([])).toEqual({ result: 'NO_MATCH' });
    expect(pickMatch([candidate('a', FACE_THRESHOLD - 0.001)])).toEqual({ result: 'NO_MATCH' });
    expect(pickMatch([candidate('a', FACE_THRESHOLD)]).result).toBe('MATCH');
  });

  it('deixa a decisão com o porteiro quando duas pessoas são parecidas demais', () => {
    const close = [candidate('a', 0.8), candidate('b', 0.8 - FACE_MARGIN / 2)];
    expect(pickMatch(close)).toEqual({ result: 'AMBIGUOUS' });
  });
});
