import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import vercel from './vercel.json' with { type: 'json' };

const humanModels = path.join(
  path.dirname(createRequire(import.meta.url).resolve('@vladmandic/human')),
  '../models',
);
const modelFiles = ['blazeface', 'facemesh', 'iris', 'antispoof', 'liveness'].flatMap((name) => [
  `${name}.json`,
  `${name}.bin`,
]);

/** Os mesmos cabeçalhos da hospedagem, para os testes conferirem o que vai ao ar. */
const securityHeaders = Object.fromEntries(
  vercel.headers.flatMap(({ headers }) => headers.map(({ key, value }) => [key, value])),
);

/** Publica os modelos que vêm no pacote npm, para o navegador não depender de outro servidor. */
function faceModels(): Plugin {
  return {
    name: 'face-models',
    configureServer(server) {
      server.middlewares.use('/models/human', (request, response, next) => {
        const file = modelFiles.find((name) => request.url?.split('?')[0] === `/${name}`);
        if (!file) return next();
        response.setHeader(
          'Content-Type',
          file.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        );
        response.end(readFileSync(path.join(humanModels, file)));
      });
    },
    generateBundle() {
      for (const file of modelFiles) {
        const source = readFileSync(path.join(humanModels, file));
        this.emitFile({ type: 'asset', fileName: `models/human/${file}`, source });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  // Lê o .env da raiz só para saber a porta da API; nada é exposto ao navegador
  const env = loadEnv(mode, '../..', 'API_PORT');

  return {
    plugins: [react(), tailwindcss(), faceModels()],
    // Só são importadas ao abrir a câmera; sem isto, o Vite recarregaria a página nessa hora
    optimizeDeps: { include: ['@vladmandic/human', 'onnxruntime-web/wasm'] },
    preview: { headers: securityHeaders },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${env.API_PORT ?? '3333'}` },
    },
  };
});
