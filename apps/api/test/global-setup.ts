import type { TestProject } from 'vitest/node';
import { recreateDatabase } from './database';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject): Promise<void> {
  project.provide('databaseUrl', await recreateDatabase('agrosafe_test'));
}
