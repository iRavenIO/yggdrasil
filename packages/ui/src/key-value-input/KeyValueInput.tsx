import { X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../button/Button';
import { control, errorText, label as labelText, mutedText, wrap } from '../classes';
import { IconButton } from '../icon-button/IconButton';
import { useControllable } from '../use-controllable';

export interface KeyValue {
  key: string;
  value: string;
}

export interface KeyValueInputProps {
  /** The name of the whole group. */
  label: string;
  value?: KeyValue[];
  defaultValue?: KeyValue[];
  onValueChange?: (pairs: KeyValue[]) => void;
  disabled?: boolean;
  labels?: {
    key?: string;
    value?: string;
    add?: string;
    remove?: string;
    duplicate?: string;
    empty?: string;
  };
}

const words = {
  key: 'Key',
  value: 'Value',
  add: 'Add',
  remove: 'Remove',
  duplicate: 'is already there',
  empty: 'No entries',
};

// A key is renamed by removing it and adding the new one, so two rows never share a key.
export function KeyValueInput({
  label,
  value,
  defaultValue = [],
  onValueChange,
  disabled = false,
  labels,
}: KeyValueInputProps) {
  const word = { ...words, ...labels };
  const [pairs, setPairs] = useControllable(value, defaultValue, onValueChange);
  const [draft, setDraft] = useState<KeyValue>({ key: '', value: '' });
  const [duplicate, setDuplicate] = useState(false);
  const keyInput = useRef<HTMLInputElement>(null);
  const errorId = useId();

  const add = () => {
    const key = draft.key.trim();
    if (!key) return;
    if (pairs.some((pair) => pair.key === key)) return setDuplicate(true);
    setPairs([...pairs, { key, value: draft.value }]);
    setDraft({ key: '', value: '' });
    keyInput.current?.focus();
  };
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    add();
  };

  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-2">
      <legend className={labelText}>{label}</legend>
      {pairs.length === 0 ? (
        <p className={mutedText}>{word.empty}</p>
      ) : (
        <ul className="flex min-w-0 flex-col gap-2">
          {pairs.map((pair) => (
            <li key={pair.key} className="flex min-w-0 flex-wrap items-center gap-2">
              <span className={`flex-1 font-mono text-small ${wrap}`}>{pair.key}</span>
              <input
                aria-label={`${word.value} ${pair.key}`}
                value={pair.value}
                onChange={(event) =>
                  setPairs(
                    pairs.map((other) =>
                      other.key === pair.key ? { ...other, value: event.target.value } : other,
                    ),
                  )
                }
                // Enter in a row must not send the form around.
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                className={`flex-1 ${control}`}
              />
              <IconButton
                label={`${word.remove} ${pair.key}`}
                icon={<X aria-hidden className="size-4" />}
                onClick={() => {
                  setPairs(pairs.filter((other) => other.key !== pair.key));
                  setDuplicate(false);
                  keyInput.current?.focus();
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <input
          ref={keyInput}
          aria-label={word.key}
          placeholder={word.key}
          aria-invalid={duplicate || undefined}
          aria-describedby={duplicate ? errorId : undefined}
          value={draft.key}
          onChange={(event) => {
            setDraft({ ...draft, key: event.target.value });
            setDuplicate(false);
          }}
          onKeyDown={onEnter}
          className={`flex-1 ${control}`}
        />
        <input
          aria-label={word.value}
          placeholder={word.value}
          value={draft.value}
          onChange={(event) => setDraft({ ...draft, value: event.target.value })}
          onKeyDown={onEnter}
          className={`flex-1 ${control}`}
        />
        <Button onClick={add}>{word.add}</Button>
      </div>
      {duplicate && (
        <p id={errorId} role="alert" className={errorText}>
          {draft.key.trim()} {word.duplicate}
        </p>
      )}
    </fieldset>
  );
}
