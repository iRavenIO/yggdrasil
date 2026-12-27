// A user, chosen by the beginning of a name or an address, or given by id. What is typed goes to the
// search of people only when it has the form of a name or an address: anything else may be a secret.
import { Field, Input } from '@iraven/odin-ui';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { usePeople } from '../../api/hooks/accounts';
import { isPerson } from '../../shell/nav';
import { useRested } from '../../shell/things';

export interface Person {
  /** What stands in the field. */
  text: string;
  /** Empty until a person is chosen or an id is given. */
  id: string;
}

const isUser = (text: string) => /^usr_[0-9A-Za-z]+$/.test(text);

export function PersonField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: Person;
  onChange: (next: Person) => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const w = (key: string, values?: Record<string, unknown>) =>
    t(`page.tryCall.${key}`, values ?? {});
  const input = useRef<HTMLInputElement>(null);
  const typed = value.text.trim();
  const rested = useRested(typed);
  const looks = !value.id && typed.length >= 2;
  const asks = looks && isPerson(typed);
  const people = usePeople(typed, asks && rested === typed);
  const found = asks ? people.data?.users : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Field label={label} help={w('userHelp')} error={error}>
        <Input
          ref={input}
          value={value.text}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            const text = event.target.value;
            onChange({ text, id: isUser(text.trim()) ? text.trim() : '' });
          }}
        />
      </Field>
      <p aria-live="polite" className="text-small text-text-muted empty:hidden">
        {looks && !asks && w('notSearched')}
        {asks && people.isError && w('searchFailed')}
        {found && w('found', { count: found.length })}
      </p>
      {found && found.length > 0 && (
        <ul aria-label={w('people')} className="flex min-w-0 flex-col gap-1">
          {found.map((one) => (
            <li key={one.id}>
              <button
                type="button"
                className="min-h-control w-full rounded-row border border-border px-2 py-1 text-start text-body wrap-anywhere hover:bg-quiet-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                onClick={() => {
                  const name = one.display_name || one.email;
                  onChange({
                    text: name === one.email ? name : `${name} (${one.email})`,
                    id: one.id,
                  });
                  // The list goes away with its button.
                  input.current?.focus();
                }}
              >
                <bdi>{one.display_name || one.email}</bdi>{' '}
                {one.display_name && <bdi className="text-small text-text-muted">{one.email}</bdi>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
