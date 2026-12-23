export interface HealthResponse {
  status: 'ok';
  version: string;
  /** Site público de demonstração, com dados fictícios. */
  demo: boolean;
}
