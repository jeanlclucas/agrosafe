import { CONSENT_TEXT } from '@agrosafe/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, errorMessage, type CurrentUser, type PersonDetails } from '../../api';
import { FaceCamera } from '../../components/FaceCamera';
import { Button, Notice } from '../../components/ui';

function Consent({ person, onDone }: { person: PersonDetails; onDone: () => void }) {
  const [accepted, setAccepted] = useState(false);
  const save = useMutation({ mutationFn: () => api.giveConsent(person.id), onSuccess: onDone });

  return (
    <div className="space-y-4">
      <p>Leia com a pessoa antes de continuar:</p>
      <ul className="list-disc space-y-2 pl-5">
        {CONSENT_TEXT.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          className="size-5 shrink-0 accent-green-700"
        />
        {person.fullName} leu e concorda.
      </label>
      {save.isError && <Notice kind="error">{errorMessage(save.error)}</Notice>}
      <Button onClick={() => save.mutate()} disabled={!accepted || save.isPending}>
        Registrar consentimento
      </Button>
    </div>
  );
}

/** Consentimento e biometria de uma pessoa. */
export function PersonFace({ id, user }: { id: string; user: CurrentUser }) {
  const queryClient = useQueryClient();
  const [attempt, setAttempt] = useState(0);
  const {
    data: person,
    isError,
    error,
  } = useQuery({
    queryKey: ['person', id],
    queryFn: () => api.person(id),
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['person', id] }),
      queryClient.invalidateQueries({ queryKey: ['list', 'people'] }),
    ]);
  const enroll = useMutation({
    mutationFn: (samples: number[][]) => api.enrollFace(id, samples),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: () => api.revokeConsent(id),
    onSuccess: () => {
      enroll.reset();
      return refresh();
    },
  });

  const consented = Boolean(person?.consents.length);
  const canEnroll = !person?.face || user.role !== 'OPERATOR';

  return (
    <div className="space-y-6">
      {isError && <Notice kind="error">{errorMessage(error)}</Notice>}
      {person && (
        <>
          {!consented && <Consent person={person} onDone={() => void refresh()} />}
          {person.face && (
            <Notice kind="success">
              Rosto cadastrado em {new Date(person.face.createdAt).toLocaleDateString('pt-BR')}.
            </Notice>
          )}
          {consented && !canEnroll && <p>Para trocar o rosto, chame um gestor.</p>}
          {consented && canEnroll && !enroll.isSuccess && (
            <div className="space-y-4">
              {person.face && <p>Uma nova captura substitui a anterior.</p>}
              {enroll.isIdle && <FaceCamera key={attempt} onCapture={enroll.mutate} />}
              {enroll.isPending && <p role="status">Salvando…</p>}
              {enroll.isError && (
                <>
                  <Notice kind="error">{errorMessage(enroll.error)}</Notice>
                  <Button
                    onClick={() => {
                      enroll.reset();
                      setAttempt(attempt + 1);
                    }}
                  >
                    Tentar de novo
                  </Button>
                </>
              )}
            </div>
          )}
          {consented && (
            <div className="space-y-3 border-t border-stone-200 pt-6 dark:border-stone-800">
              {revoke.isError && <Notice kind="error">{errorMessage(revoke.error)}</Notice>}
              <Button
                variant="danger"
                disabled={revoke.isPending}
                onClick={() => {
                  const question = `Revogar o consentimento de ${person.fullName}? O rosto cadastrado será apagado.`;
                  if (window.confirm(question)) revoke.mutate();
                }}
              >
                Revogar consentimento
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
