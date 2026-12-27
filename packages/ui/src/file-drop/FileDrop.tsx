import { say } from '../say';
import { Loader2, Upload } from 'lucide-react';
import { useContext, useId, useRef, useState } from 'react';
import { Button } from '../button/Button';
import { errorText, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { FieldContext, useControl } from '../field/context';

export interface FileDropProps {
  onFiles: (files: File[]) => void;
  /** Endings such as ".csv", or types such as "application/json" and "image/*". */
  accept?: string[];
  maxBytes?: number;
  multiple?: boolean;
  disabled?: boolean;
  loading?: boolean;
  locale?: string;
  id?: string;
  labels?: {
    choose?: string;
    drop?: string;
    loading?: string;
    accepted?: (types: string) => string;
    limit?: (size: string) => string;
    refusedType?: (name: string) => string;
    tooLarge?: (name: string, size: string, limit: string) => string;
    onlyOne?: string;
  };
}

function writeSize(bytes: number, locale: string | undefined): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
  let at = 0;
  let size = bytes;
  while (size >= 1000 && at < units.length - 1) {
    size /= 1000;
    at += 1;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[at]!,
    maximumFractionDigits: 1,
  }).format(size);
}

function accepts(file: File, accept: string[]): boolean {
  const name = file.name.toLowerCase();
  return accept.some((rule) => {
    const wanted = rule.toLowerCase();
    if (wanted.startsWith('.')) return name.endsWith(wanted);
    if (wanted.endsWith('/*')) return file.type.startsWith(wanted.slice(0, -1));
    return file.type === wanted;
  });
}

export function FileDrop({
  onFiles,
  accept,
  maxBytes,
  multiple = false,
  disabled = false,
  loading = false,
  locale,
  labels,
  ...rest
}: FileDropProps) {
  const [refused, setRefused] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const rules = useId();
  const field = useContext(FieldContext);
  const own = useControl({ ...rest, 'aria-describedby': rules });
  const off = disabled || loading;

  const take = (given: ArrayLike<File>) => {
    if (off) return;
    const files = Array.from(given);
    if (files.length === 0) return;
    const no: string[] = [];
    let good = files.filter((file) => {
      if (accept && !accepts(file, accept)) {
        no.push(
          (labels?.refusedType ?? ((n) => say('{{n}}: this type is not accepted', { n })))(
            file.name,
          ),
        );
      } else if (maxBytes !== undefined && file.size > maxBytes) {
        const write =
          labels?.tooLarge ??
          ((n, s, l) => say('{{n}} is too large: {{s}}. The limit is {{l}}', { n, s, l }));
        no.push(write(file.name, writeSize(file.size, locale), writeSize(maxBytes, locale)));
      } else return true;
      return false;
    });
    if (!multiple && good.length > 1) {
      no.push(labels?.onlyOne ?? say('Only one file can be taken'));
      good = [];
    }
    setRefused(no);
    setChosen(good.map((file) => file.name));
    if (good.length > 0) onFiles(good);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        onDragOver={(event) => {
          // Also when off: the browser must not open the file.
          event.preventDefault();
          setOver(!off);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer.files);
        }}
        className={cn(
          'flex min-w-0 flex-col items-center gap-2 rounded-card border border-dashed border-line-control p-5 text-center',
          over ? 'border-line-control bg-chosen' : 'bg-card',
          disabled && 'opacity-60',
        )}
      >
        <p className={cn('text-body', wrap)}>{labels?.drop ?? say('Drop files here, or')}</p>
        <Button
          {...own}
          aria-labelledby={field ? `${field.labelId} ${own.id}-text` : undefined}
          disabled={disabled}
          loading={loading}
          {...(labels?.loading && { labels: { loading: labels.loading } })}
          icon={
            loading ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : (
              <Upload aria-hidden className="size-4" />
            )
          }
          onClick={() => input.current?.click()}
        >
          <span id={`${own.id}-text`}>{labels?.choose ?? say('Choose files')}</span>
        </Button>
        <p id={rules} className={mutedText}>
          {accept && (
            <span>{(labels?.accepted ?? ((t) => `Accepted: ${t}.`))(accept.join(', '))} </span>
          )}
          {maxBytes !== undefined && (
            <span>
              {(labels?.limit ?? ((s) => say('At most {{s}} for a file.', { s })))(
                writeSize(maxBytes, locale),
              )}
            </span>
          )}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          multiple={multiple}
          accept={accept?.join(',')}
          onChange={(event) => {
            take(event.target.files ?? []);
            // The same file can be chosen again.
            event.target.value = '';
          }}
        />
      </div>
      <ul aria-live="polite" className="flex min-w-0 flex-col">
        {chosen.map((name, at) => (
          <li key={`${name}-${at}`} className={cn('text-body', wrap)}>
            {name}
          </li>
        ))}
      </ul>
      {refused.length > 0 && (
        <div role="alert">
          {refused.map((message, at) => (
            <p key={at} className={errorText}>
              {message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
