import { randomBytes } from 'node:crypto';
import { FACE_VECTOR_LENGTH } from '@agrosafe/shared';
import { describe, expect, it } from 'vitest';
import { decryptVectors, encryptVectors } from './face-crypto';

const key = randomBytes(32);
const vectors = [0.25, -0.5].map((value) => Array<number>(FACE_VECTOR_LENGTH).fill(value));

describe('criptografia das assinaturas faciais', () => {
  it('devolve as mesmas assinaturas', () => {
    const data = encryptVectors(key, 'ana', vectors);
    expect(decryptVectors(key, 'ana', data).map((vector) => Array.from(vector))).toEqual(vectors);
  });

  it('gera um conteúdo diferente a cada gravação', () => {
    expect(encryptVectors(key, 'ana', vectors)).not.toEqual(encryptVectors(key, 'ana', vectors));
  });

  it('recusa outra chave, outra pessoa ou conteúdo alterado', () => {
    const data = encryptVectors(key, 'ana', vectors);
    expect(() => decryptVectors(randomBytes(32), 'ana', data)).toThrow();
    expect(() => decryptVectors(key, 'bia', data)).toThrow();
    data[data.length - 1]! ^= 1;
    expect(() => decryptVectors(key, 'ana', data)).toThrow();
  });
});
