import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';

const buttonStyles = {
  primary: 'bg-green-700 text-white hover:bg-green-800',
  secondary:
    'border border-stone-300 bg-white text-stone-900 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800',
  danger:
    'border border-red-300 text-red-800 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950',
};
const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonStyles;
  size?: 'normal' | 'large';
};

export function Button({
  variant = 'primary',
  size = 'normal',
  className = '',
  ...props
}: ButtonProps) {
  const dimensions = size === 'large' ? 'min-h-14 px-6 text-lg' : 'min-h-11 px-4';
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${focusRing} ${dimensions} ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

const controlStyle =
  'min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-green-600 aria-invalid:border-red-600 dark:border-stone-600 dark:bg-stone-900';

interface ControlProps {
  label: string;
  error?: string;
  hint?: string;
}

function Labelled({
  id,
  label,
  error,
  hint,
  children,
}: ControlProps & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {(error ?? hint) && (
        <p
          id={`${id}-note`}
          className={`text-sm ${error ? 'text-red-700 dark:text-red-400' : 'text-stone-600 dark:text-stone-400'}`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & ControlProps) {
  const id = useId();
  return (
    <Labelled id={id} label={label} error={error} hint={hint}>
      <input
        id={id}
        className={controlStyle}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...props}
      />
    </Labelled>
  );
}

export function Select({
  label,
  error,
  hint,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & ControlProps) {
  const id = useId();
  return (
    <Labelled id={id} label={label} error={error} hint={hint}>
      <select
        id={id}
        className={controlStyle}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...props}
      >
        {children}
      </select>
    </Labelled>
  );
}

const noticeStyles = {
  success:
    'border-green-300 bg-green-50 text-green-950 dark:border-green-900 dark:bg-green-950 dark:text-green-100',
  warning:
    'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100',
  error:
    'border-red-300 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950 dark:text-red-100',
};

export function Notice({
  kind,
  children,
}: {
  kind: keyof typeof noticeStyles;
  children: ReactNode;
}) {
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border p-4 ${noticeStyles[kind]}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

/** Janela nativa: o navegador cuida do foco, da tecla Esc e do bloqueio do fundo. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-xl bg-white p-0 text-stone-900 backdrop:bg-black/60 dark:bg-stone-900 dark:text-stone-100"
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={() => dialog.current?.close()}
            className={`-m-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 ${focusRing}`}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-sm text-stone-600 dark:text-stone-400">
        {total} {total === 1 ? 'registro' : 'registros'}
        {pages > 1 && `, página ${page} de ${pages}`}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            Anterior
          </Button>
          <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
            Próxima
          </Button>
        </div>
      )}
    </nav>
  );
}
