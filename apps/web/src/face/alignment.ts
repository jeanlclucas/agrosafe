export type Point = readonly [x: number, y: number];
/** Parâmetros de `CanvasRenderingContext2D.setTransform`. */
export type Transform = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

/** Lado, em pixels, do recorte que o modelo SFace recebe. */
export const FACE_SIZE = 112;

/**
 * Onde o SFace espera encontrar, no recorte: olho à esquerda da imagem, olho à direita, ponta do
 * nariz e os dois cantos da boca.
 */
export const REFERENCE_POINTS: readonly Point[] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

/**
 * Rotação, escala e deslocamento que melhor levam `from` até `to` (mínimos quadrados).
 * Deixa todo rosto reto e do mesmo tamanho, para que o modelo compare só as feições.
 */
export function similarityTransform(from: readonly Point[], to: readonly Point[]): Transform {
  const center = (points: readonly Point[]): Point => [
    points.reduce((sum, [x]) => sum + x, 0) / points.length,
    points.reduce((sum, [, y]) => sum + y, 0) / points.length,
  ];
  const [fromX, fromY] = center(from);
  const [toX, toY] = center(to);

  let dot = 0;
  let cross = 0;
  let spread = 0;
  from.forEach(([x, y], index) => {
    const target = to[index];
    if (!target) throw new Error('As duas listas precisam ter a mesma quantidade de pontos');
    const [dx, dy, tx, ty] = [x - fromX, y - fromY, target[0] - toX, target[1] - toY];
    dot += dx * tx + dy * ty;
    cross += dx * ty - dy * tx;
    spread += dx * dx + dy * dy;
  });
  if (spread === 0) throw new Error('Os pontos não podem ser todos iguais');

  const a = dot / spread;
  const b = cross / spread;
  return [a, b, -b, a, toX - a * fromX + b * fromY, toY - b * fromX - a * fromY];
}
