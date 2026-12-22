import type { QueryClient } from '@tanstack/react-query';

/**
 * Volta ao login e apaga da memória o que a pessoa viu, para não ficar para a próxima.
 * A consulta da sessão precisa continuar existindo, porque é ela que troca a tela.
 */
export function endSession(queryClient: QueryClient): void {
  queryClient.setQueryData(['me'], null);
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'me' });
}
