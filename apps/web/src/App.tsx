import { ROLE_LABEL } from '@agrosafe/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChartColumn,
  ClipboardList,
  DoorOpen,
  History as HistoryIcon,
  LogOut,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { api, errorMessage, type CurrentUser } from './api';
import { Button, Notice } from './components/ui';
import { useDemo, useHealth } from './lib/demo';
import { endSession } from './lib/session';
import { Audit } from './pages/Audit';
import { Dashboard } from './pages/Dashboard';
import { Gate } from './pages/gate/Gate';
import { History } from './pages/History';
import { Inside } from './pages/Inside';
import { Login } from './pages/Login';
import { Registers } from './pages/registers/Registers';

const LINKS = [
  { to: '/portaria', label: 'Portaria', Icon: DoorOpen },
  { to: '/dentro', label: 'Dentro agora', Icon: Users },
  { to: '/painel', label: 'Painel', Icon: ChartColumn },
  { to: '/historico', label: 'Histórico', Icon: HistoryIcon },
  { to: '/cadastros', label: 'Cadastros', Icon: ClipboardList },
];
const AUDIT_LINK = { to: '/auditoria', label: 'Auditoria', Icon: ScrollText };

function DemoBanner() {
  return (
    <p className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
      Demonstração com pessoas e granjas fictícias. Não digite dados reais: o que você registrar
      fica visível para outros visitantes até o próximo reinício, no máximo em um dia.
    </p>
  );
}

function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p role="status" className="p-6">
      {slow ? 'O servidor está iniciando. Isso pode levar cerca de um minuto…' : 'Carregando…'}
    </p>
  );
}

function Shell({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const isDemo = useDemo();
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => endSession(queryClient),
  });
  const links = user.role === 'ADMIN' ? [...LINKS, AUDIT_LINK] : LINKS;

  return (
    <div className="lg:grid lg:grid-cols-[15rem_1fr]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-white focus:p-3 focus:text-stone-900"
      >
        Ir para o conteúdo
      </a>
      <header className="border-b border-stone-200 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0 dark:border-stone-800">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:space-y-4 lg:p-5">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck aria-hidden className="size-6 text-green-700 dark:text-green-500" />
            AgroSafe
          </p>
          <div className="flex items-center gap-3 text-sm lg:justify-between">
            <p className="text-right leading-tight lg:text-left">
              {user.name}
              <span className="block text-stone-600 dark:text-stone-400">
                {ROLE_LABEL[user.role]}
              </span>
            </p>
            <Button
              variant="secondary"
              aria-label="Sair"
              title="Sair"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
            >
              <LogOut aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
        <nav aria-label="Principal" className="overflow-x-auto px-2 pb-2 lg:px-3">
          <ul className="flex gap-1 lg:flex-col">
            {links.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 font-medium whitespace-nowrap hover:bg-stone-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 aria-[current=page]:bg-green-700 aria-[current=page]:text-white dark:hover:bg-stone-900"
                >
                  <Icon aria-hidden className="size-5 shrink-0" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="conteudo" className="min-w-0">
        {isDemo && <DemoBanner />}
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {logout.isError && <Notice kind="error">{errorMessage(logout.error)}</Notice>}
          <Routes>
            <Route path="/portaria" element={<Gate user={user} />} />
            <Route path="/dentro" element={<Inside user={user} />} />
            <Route path="/painel" element={<Dashboard />} />
            <Route path="/historico" element={<History user={user} />} />
            <Route path="/cadastros/:path?" element={<Registers user={user} />} />
            {user.role === 'ADMIN' && <Route path="/auditoria" element={<Audit />} />}
            <Route path="*" element={<Navigate to="/portaria" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export function App() {
  const {
    data: user,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    // Cobre o tempo de um servidor gratuito acordar
    retry: 4,
    retryDelay: 3000,
    staleTime: 60_000,
  });
  const health = useHealth();

  if (isPending || health.isPending) return <Loading />;
  if (error && user === undefined) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6">
        <Notice kind="error">{errorMessage(error)}</Notice>
        <Button onClick={() => void refetch()}>Tentar de novo</Button>
      </main>
    );
  }
  return user ? <Shell user={user} /> : <Login />;
}
