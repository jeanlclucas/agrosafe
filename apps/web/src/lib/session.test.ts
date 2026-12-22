import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { endSession } from './session';

it('avisa a tela que a sessão acabou e apaga os dados vistos', () => {
  const client = new QueryClient();
  client.setQueryData(['me'], { name: 'Ana' });
  client.setQueryData(['list', 'people'], ['dado pessoal']);
  const observer = new QueryObserver(client, { queryKey: ['me'], enabled: false });
  const unsubscribe = observer.subscribe(() => undefined);

  endSession(client);

  expect(observer.getCurrentResult().data).toBeNull();
  expect(client.getQueryData(['list', 'people'])).toBeUndefined();
  unsubscribe();
});
