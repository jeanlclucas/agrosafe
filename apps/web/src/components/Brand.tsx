import { ShieldCheck } from 'lucide-react';

/** Nome e resumo do sistema, para as telas que aparecem antes do login. */
export function Brand() {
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
