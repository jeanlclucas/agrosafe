/** Junta as capturas em uma assinatura só, mais estável do que qualquer uma delas. */
export function mergeSamples(samples: number[][]): number[] {
  const sum = samples[0]!.map((_, index) =>
    samples.reduce((total, sample) => total + sample[index]!, 0),
  );
  const length = Math.hypot(...sum);
  return sum.map((value) => value / length);
}
