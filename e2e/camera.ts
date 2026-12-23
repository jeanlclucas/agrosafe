import { createRequire } from 'node:module';
import path from 'node:path';
import type { Page } from '@playwright/test';

type Box = [x: number, y: number, width: number, height: number];
interface Face {
  crop: Box;
  /** Centro, largura e altura de cada olho, no quadro de 640x480. */
  eyes: [Box, Box];
}

// Fotos de exemplo do pacote Human: as duas primeiras são da mesma pessoa
export const FACES = {
  enrolled: {
    crop: [1172, 283, 106, 90],
    eyes: [
      [286, 231, 35, 12],
      [370, 231, 35, 12],
    ],
  },
  samePerson: {
    crop: [1598, 283, 106, 90],
    eyes: [
      [289, 231, 44, 16],
      [381, 236, 37, 11],
    ],
  },
  stranger: {
    crop: [534, 846, 106, 90],
    eyes: [
      [276, 223, 29, 10],
      [361, 224, 37, 11],
    ],
  },
} satisfies Record<string, Face>;

const photos = path.join(
  path.dirname(createRequire(import.meta.url).resolve('@vladmandic/human')),
  '../assets/screenshot-facematch.jpg',
);

/**
 * O GitHub não tem placa de vídeo, e cada quadro leva mais tempo para ser analisado do que dura uma
 * piscada. Com o relógio da página mais lento, a prova de vida é testada com os limites de verdade.
 */
const CLOCK_SLOWDOWN = process.env.CI ? 6 : 1;

/** Troca a câmera por uma foto que pisca, pintando a pele da pálpebra sobre os olhos. */
export async function simulateCamera(page: Page, face: Face): Promise<void> {
  await page.route('**/camera-simulada.jpg', (route) => route.fulfill({ path: photos }));
  await page.addInitScript((slowdown) => {
    const realNow = performance.now.bind(performance);
    performance.now = () => realNow() / slowdown;
  }, CLOCK_SLOWDOWN);
  await page.addInitScript(({ crop, eyes }) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const photo = await createImageBitmap(
        await (await fetch('/camera-simulada.jpg')).blob(),
        ...crop,
      );
      const still = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
      const base = still.getContext('2d')!;
      base.fillStyle = '#777';
      base.fillRect(0, 0, 640, 480);
      base.drawImage(photo, 144, 90, 353, 300);

      const output = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
      const context = output.getContext('2d')!;
      const draw = () => {
        context.drawImage(still, 0, 0);
        if (performance.now() % 2500 > 500) return;
        for (const [x, y, width, height] of eyes) {
          const left = x - width * 0.6;
          const wide = width * 1.2;
          const lid = height * 2.5;
          context.drawImage(still, left, y - lid * 1.7, wide, lid * 0.8, left, y - lid * 0.9, wide, lid * 1.5); // prettier-ignore
        }
      };
      draw();
      setInterval(draw, 40);
      return output.captureStream(25);
    };
  }, face);
}
