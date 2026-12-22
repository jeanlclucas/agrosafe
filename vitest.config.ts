import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['{packages,apps}/*/{src,prisma}/**/*.test.{ts,tsx}'] } },
      {
        test: {
          name: 'db',
          include: ['apps/api/test/**/*.dbtest.ts'],
          globalSetup: 'apps/api/test/global-setup.ts',
        },
      },
    ],
  },
});
