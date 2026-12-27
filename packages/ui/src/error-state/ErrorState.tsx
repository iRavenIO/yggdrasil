import { say } from '../say';
import { CircleAlert } from 'lucide-react';
import { Button } from '../button/Button';
import { mutedText, wrap } from '../classes';
import { useFrame } from '../card/in-card';
import { cn } from '../cn';
import { CopyButton } from '../copy/CopyButton';

export interface ErrorStateProps {
  /** What the client of the API throws has these fields. */
  error: { code: string; message: string; requestId?: string };
  onRetry?: () => void;
  retrying?: boolean;
  labels?: {
    title?: string;
    /** What was not lost, after what happened. */
    kept?: string;
    code?: string;
    requestId?: string;
    copy?: string;
    copied?: string;
    copyFailed?: string;
    retry?: string;
  };
}

export function ErrorState({ error, onRetry, retrying = false, labels }: ErrorStateProps) {
  const frame = useFrame();
  const value = cn('font-mono select-all', wrap);
  return (
    <div
      role="alert"
      className={cn(
        'flex min-w-0 flex-col items-start gap-3 text-body text-text',
        frame && `p-4 ${frame}`,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <CircleAlert aria-hidden className="mt-(--space-half) size-4 shrink-0 text-danger" />
        <div className={wrap}>
          <p className="font-semibold">{labels?.title ?? say('This could not be shown')}</p>
          {error.message && <p className="text-text-muted">{error.message}</p>}
          {labels?.kept && <p className="text-text-muted">{labels.kept}</p>}
        </div>
      </div>
      <dl className="flex min-w-0 flex-col gap-1 text-small">
        <div className="flex min-w-0 flex-wrap gap-2">
          <dt className={mutedText}>{labels?.code ?? say('Error code')}</dt>
          <dd className={value}>{error.code}</dd>
        </div>
        {error.requestId && (
          <div className="flex min-w-0 flex-wrap gap-2">
            <dt className={mutedText}>{labels?.requestId ?? say('Request id')}</dt>
            <dd className={value}>{error.requestId}</dd>
          </div>
        )}
      </dl>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {onRetry && (
          <Button loading={retrying} onClick={onRetry}>
            {labels?.retry ?? say('Try again')}
          </Button>
        )}
        {error.requestId && (
          <CopyButton
            key={error.requestId}
            text={error.requestId}
            label={labels?.copy ?? say('Copy request id')}
            copied={labels?.copied ?? say('Copied')}
            failed={
              labels?.copyFailed ?? say('Could not copy. Select the id and copy it yourself.')
            }
          />
        )}
      </div>
    </div>
  );
}
