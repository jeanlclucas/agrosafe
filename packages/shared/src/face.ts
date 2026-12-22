import type { PersonType } from './constants';

/**
 * Semelhança mínima (cosseno) para considerar que dois rostos são da mesma pessoa.
 */
export const FACE_THRESHOLD = 0.5;
/** Vantagem mínima sobre a segunda pessoa mais parecida. Abaixo disso, o porteiro decide. */
export const FACE_MARGIN = 0.05;

export interface FaceCandidate {
  personId: string;
  similarity: number;
}

export type FaceMatch =
  ({ result: 'MATCH' } & FaceCandidate) | { result: 'AMBIGUOUS' } | { result: 'NO_MATCH' };

export interface FaceCheckResult {
  result: FaceMatch['result'];
  /** Enviado junto com a entrada para comprovar a identificação. */
  checkId: string;
  person: { id: string; fullName: string; type: PersonType } | null;
}

/** Cosseno entre duas assinaturas de tamanho 1: perto de 1 para o mesmo rosto, de 0 para outro. */
export function compareVectors(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new Error('As assinaturas têm tamanhos diferentes');
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

export const isSamePerson = (a: ArrayLike<number>, b: ArrayLike<number>): boolean =>
  compareVectors(a, b) >= FACE_THRESHOLD;

/** Escolhe a pessoa mais parecida, desde que passe do mínimo e se destaque das demais. */
export function pickMatch(candidates: readonly FaceCandidate[]): FaceMatch {
  const [best, second] = [...candidates].sort((a, b) => b.similarity - a.similarity);
  if (!best || best.similarity < FACE_THRESHOLD) return { result: 'NO_MATCH' };
  if (second && best.similarity - second.similarity < FACE_MARGIN) return { result: 'AMBIGUOUS' };
  return { result: 'MATCH', ...best };
}
