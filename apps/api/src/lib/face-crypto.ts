import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { FACE_VECTOR_LENGTH } from '@agrosafe/shared';

const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Protege as assinaturas com AES-256-GCM, no formato IV + etiqueta + conteúdo.
 * O id da pessoa entra na autenticação: copiar a assinatura para o cadastro de outra invalida o
 * registro.
 */
export function encryptVectors(
  key: Buffer,
  personId: string,
  vectors: number[][],
): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(personId));
  const plain = Buffer.from(Float32Array.from(vectors.flat()).buffer);
  const content = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Uint8Array.from(Buffer.concat([iv, cipher.getAuthTag(), content]));
}

export function decryptVectors(key: Buffer, personId: string, data: Uint8Array): Float32Array[] {
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  })
    .setAAD(Buffer.from(personId))
    .setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  const plain = Buffer.concat([
    decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]);
  const values = new Float32Array(Uint8Array.from(plain).buffer);
  return Array.from({ length: values.length / FACE_VECTOR_LENGTH }, (_, index) =>
    values.subarray(index * FACE_VECTOR_LENGTH, (index + 1) * FACE_VECTOR_LENGTH),
  );
}
