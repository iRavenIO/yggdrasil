import { say } from '../say';
import { X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { chip, control, errorText, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { useControl } from '../field/context';
import { IconButton } from '../icon-button/IconButton';
import { useControllable } from '../use-controllable';

export interface TagInputProps {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (tags: string[]) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: { remove?: string; duplicate?: string; empty?: string };
}

export function TagInput({
  value,
  defaultValue = [],
  onValueChange,
  disabled = false,
  labels,
  ...rest
}: TagInputProps) {
  const [tags, setTags] = useControllable(value, defaultValue, onValueChange);
  const [draft, setDraft] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const field = useControl(rest);

  const add = () => {
    const tag = draft.trim();
    if (!tag) return;
    if (tags.includes(tag)) return setDuplicate(true);
    setTags([...tags, tag]);
    setDraft('');
  };
  const remove = (tag: string) => {
    setTags(tags.filter((other) => other !== tag));
    setDuplicate(false);
    input.current?.focus();
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {tags.length > 0 && (
        <ul className="flex min-w-0 flex-wrap gap-1">
          {tags.map((tag) => (
            <li key={tag} className={chip}>
              <span className={wrap}>{tag}</span>
              <IconButton
                label={`${labels?.remove ?? say('Remove')} ${tag}`}
                icon={<X aria-hidden className="size-4" />}
                disabled={disabled}
                onClick={() => remove(tag)}
              />
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        {...field}
        aria-label={rest['aria-label']}
        aria-invalid={duplicate || field['aria-invalid']}
        aria-describedby={cn(field['aria-describedby'], duplicate && errorId) || undefined}
        disabled={disabled}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setDuplicate(false);
        }}
        onKeyDown={(event) => {
          // An input method uses Enter to finish a word.
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            add();
          } else if (event.key === 'Backspace' && draft === '' && tags.length > 0) {
            remove(tags[tags.length - 1]!);
          }
        }}
        className={control}
      />
      {/* Under the field, so that the labels of a row stand on one line. */}
      {tags.length === 0 && <p className={mutedText}>{labels?.empty ?? say('No tags')}</p>}
      {duplicate && (
        <p id={errorId} role="alert" className={errorText}>
          {draft.trim()} {labels?.duplicate ?? say('is already there')}
        </p>
      )}
    </div>
  );
}
