import type { QueryClient } from '@tanstack/react-query';

const KEPT: unknown[] = ['me', 'health'];

/**
 * Volta ao login e apaga da memória o que a pessoa viu, para não ficar para a próxima.
 * A consulta da sessão precisa continuar existindo, porque é ela que troca a tela. A do servidor
 * não tem nada de pessoal.
 */
export function endSession(queryClient: QueryClient): void {
  queryClient.setQueryData(['me'], null);
  queryClient.removeQueries({ predicate: ({ queryKey }) => !KEPT.includes(queryKey[0]) });
}
