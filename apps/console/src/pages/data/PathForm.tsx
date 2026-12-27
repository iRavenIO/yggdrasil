// A path that the member writes, for a new note and for a move.
import { Button, Field, Input } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Refused } from './why';

export interface PathFormProps {
  initial: string;
  help: string;
  /** What the button does. */
  action: string;
  /** Why the path is not sent, or nothing. */
  check?: (path: string) => string | undefined;
  busy: boolean;
  error: unknown;
  onSend: (path: string) => void;
  onCancel: () => void;
}

export function PathForm({ initial, help, action, check, ...rest }: PathFormProps) {
  const { busy, error, onSend, onCancel } = rest;
  const { t } = useTranslation();
  const [path, setPath] = useState(initial);
  const [wrong, setWrong] = useState<string>();
  return (
    <form
      className="flex min-w-0 flex-col items-start gap-3 rounded-card border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const why = path ? check?.(path) : t('page.data.path.empty');
        setWrong(why);
        if (!why && !busy) onSend(path);
      }}
    >
      <Field label={t('page.data.path.label')} help={help} error={wrong}>
        <Input
          autoFocus
          value={path}
          onChange={(event) => setPath(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          dir="auto"
        />
      </Field>
      <Refused error={error} of="path" />
      <span className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={busy}>
          {action}
        </Button>
        <Button data-cancel onClick={onCancel} disabled={busy}>
          {t('common.cancel')}
        </Button>
      </span>
    </form>
  );
}
