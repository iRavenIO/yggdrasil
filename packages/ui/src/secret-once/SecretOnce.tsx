import { say } from '../say';
import { TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../button/Button';
import { focusRing, wrap } from '../classes';
import { cn } from '../cn';
import { CopyButton } from '../copy/CopyButton';
import { Dialog } from '../dialog/Dialog';

export interface SecretOnceProps {
  /** The secret to show, or nothing. The caller drops it in `onClose`. */
  secret: string | null;
  onClose: () => void;
  labels?: {
    title?: string;
    warning?: string;
    secret?: string;
    copy?: string;
    copied?: string;
    copyFailed?: string;
    done?: string;
  };
}

/**
 * A secret, shown one time. Only its own button closes it, so that Escape or a stray press cannot
 * lose it. A closed secret is not shown again, even if the caller keeps passing it.
 */
export function SecretOnce({ secret, onClose, labels }: SecretOnceProps) {
  const [closed, setClosed] = useState<string | null>(null);
  const text = useRef<HTMLElement>(null);
  const open = secret !== null && secret !== '' && secret !== closed;
  const select = () => {
    if (text.current) window.getSelection()?.selectAllChildren(text.current);
  };
  return (
    <Dialog
      open={open}
      dismissible={false}
      title={labels?.title ?? say('Your new secret')}
      footer={
        <Button
          variant="primary"
          onClick={() => {
            setClosed(secret);
            onClose();
          }}
        >
          {labels?.done ?? say('I have saved it')}
        </Button>
      }
    >
      {open && (
        <>
          <p className={cn('flex items-start gap-2 text-body', wrap)}>
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-warning" />
            <span className={wrap}>
              {labels?.warning ??
                say('Copy it now. It is shown only once and cannot be shown again.')}
            </span>
          </p>
          <code
            ref={text}
            tabIndex={0}
            role="textbox"
            aria-readonly
            aria-label={labels?.secret ?? say('Secret')}
            onFocus={select}
            className={cn(
              'rounded-row border border-line-control bg-well px-3 py-2 font-mono text-code break-all select-all',
              focusRing,
            )}
          >
            {secret}
          </code>
          <CopyButton
            key={secret}
            text={secret}
            label={labels?.copy ?? say('Copy')}
            copied={labels?.copied ?? say('Copied')}
            failed={
              labels?.copyFailed ?? say('Could not copy. Select the text and copy it yourself.')
            }
            onFail={select}
          />
        </>
      )}
    </Dialog>
  );
}
