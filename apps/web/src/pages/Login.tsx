import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { Button, Field, Notice } from '../components/ui';

export function Login() {
  const queryClient = useQueryClient();
  const login = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      api.login(email, password),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    login.mutate({ email: String(data.get('email')), password: String(data.get('password')) });
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          <ShieldCheck aria-hidden className="size-9 text-green-700 dark:text-green-500" />
          AgroSafe
        </h1>
        <p className="text-stone-600 dark:text-stone-300">
          Controle de acesso a granjas com verificação de vazio sanitário.
        </p>
        <Field label="E-mail" name="email" type="email" autoComplete="username" required />
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {login.isError && <Notice kind="error">{errorMessage(login.error)}</Notice>}
        <Button type="submit" disabled={login.isPending} className="w-full">
          {login.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
    </main>
  );
}
