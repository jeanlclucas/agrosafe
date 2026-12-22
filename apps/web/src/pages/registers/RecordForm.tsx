import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage, type Named } from '../../api';
import { Button, Field, Notice, Select } from '../../components/ui';
import { useList } from '../../lib/queries';
import { toPayload, toValues } from './form';
import type { FormField, Resource, Row } from './resources';

interface ControlProps {
  field: FormField;
  value: string;
  required: boolean;
  error: string | undefined;
  onChange: (value: string) => void;
}

function SourceSelect({ field, source, ...props }: ControlProps & { source: string }) {
  const { data } = useList<Named>(source, { pageSize: 100, active: true });
  const options = data?.items.map(({ id, name }) => ({ value: id, label: name })) ?? [];
  return <OptionSelect field={field} options={options} {...props} />;
}

function OptionSelect({
  field,
  options,
  value,
  required,
  error,
  onChange,
}: ControlProps & { options: { value: string; label: string }[] }) {
  return (
    <Select
      label={field.label}
      hint={field.hint}
      error={error}
      required={required}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{required ? 'Escolha' : 'Nenhuma'}</option>
      {/* Um item desativado não vem na lista, mas não pode sumir do cadastro que o usa */}
      {value && !options.some((option) => option.value === value) && (
        <option value={value}>Atual</option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}

function Control(props: ControlProps) {
  const { field, value, required, error, onChange } = props;
  if (field.source) return <SourceSelect source={field.source} {...props} />;
  if (field.options) return <OptionSelect options={field.options} {...props} />;
  return (
    <Field
      label={required ? field.label : `${field.label} (opcional)`}
      hint={field.hint}
      error={error}
      type={field.type ?? 'text'}
      min={field.type === 'number' ? 0 : undefined}
      autoComplete={field.type === 'password' ? 'new-password' : 'off'}
      required={required}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function RecordForm({
  resource,
  row,
  onDone,
}: {
  resource: Resource;
  /** Registro em edição. Sem ele, o formulário cria um novo. */
  row?: Row;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [original] = useState(() => toValues(resource.fields, row));
  const [values, setValues] = useState(original);
  const save = useMutation({
    mutationFn: (payload: object) =>
      row ? api.update(resource.path, row.id, payload) : api.create(resource.path, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['list'] });
      void queryClient.invalidateQueries({ queryKey: ['person'] });
      onDone();
    },
  });
  const fieldErrors = save.error instanceof ApiError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = toPayload(resource.fields, values, row && original);
    if (row && Object.keys(payload).length === 0) onDone();
    else save.mutate(payload);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {resource.fields.map((field) => (
        <Control
          key={field.name}
          field={field}
          value={values[field.name] ?? ''}
          required={field.requiredOnCreate ? !row : !field.optional}
          error={fieldErrors[field.name]}
          onChange={(value) => setValues({ ...values, [field.name]: value })}
        />
      ))}
      {save.isError && <Notice kind="error">{errorMessage(save.error)}</Notice>}
      <Button type="submit" className="w-full" disabled={save.isPending}>
        {save.isPending ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  );
}
