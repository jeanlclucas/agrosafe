import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import { api, errorMessage, type DemoRole } from '../api';
import { Button, Field, Notice } from '../components/ui';
import { useDemo } from '../lib/demo';

function Brand() {
  return (
    <>
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
        <ShieldCheck aria-hidden className="size-9 text-green-700 dark:text-green-500" />
        AgroSafe
      </h1>
      <p className="text-stone-600 dark:text-stone-300">
        Controle de acesso a granjas com verificação de vazio sanitário.
      </p>
    </>
  );
}

function DemoLogin() {
  const queryClient = useQueryClient();
  const login = useMutation({
    mutationFn: (role: DemoRole) => api.loginDemo(role),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  });

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm space-y-5">
        <Brand />
        <Notice kind="warning">
          Demonstração com dados fictícios, que voltam ao início todos os dias. O reconhecimento
          facial e os cadastros ficam desligados aqui.
        </Notice>
        {login.isError && <Notice kind="error">{errorMessage(login.error)}</Notice>}
        <Button
          size="large"
          className="w-full"
          disabled={login.isPending}
          onClick={() => login.mutate('MANAGER')}
        >
          Entrar como gestor
        </Button>
        <Button
          size="large"
          variant="secondary"
          className="w-full"
          disabled={login.isPending}
          onClick={() => login.mutate('OPERATOR')}
        >
          Entrar como porteiro
        </Button>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          O gestor pode liberar um bloqueio com justificativa. O porteiro, não.
        </p>
      </div>
    </main>
  );
}

function PasswordLogin() {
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
        <Brand />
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

export function Login() {
  return useDemo() ? <DemoLogin /> : <PasswordLogin />;
}
