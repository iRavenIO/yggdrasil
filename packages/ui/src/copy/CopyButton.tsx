import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button, type ButtonVariant } from '../button/Button';
import { errorText, mutedText } from '../classes';

export interface CopyButtonProps {
  text: string;
  label: string;
  copied: string;
  failed: string;
  onFail?: () => void;
  variant?: ButtonVariant;
}

/** Copies, and says whether the browser let it. */
export function CopyButton({ text, label, copied, failed, onFail, variant }: CopyButtonProps) {
  const [result, setResult] = useState<boolean | null>(null);
  const copy = async () => {
    try {
      // There is no clipboard at all on an address without TLS: this throws too.
      await navigator.clipboard.writeText(text);
      setResult(true);
    } catch {
      setResult(false);
      onFail?.();
    }
  };
  const Icon = result ? Check : Copy;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <Button
        {...(variant && { variant })}
        icon={<Icon aria-hidden className="size-4 shrink-0" />}
        onClick={() => void copy()}
      >
        {label}
      </Button>
      <span role="status" className={result === false ? errorText : mutedText}>
        {result === null ? '' : result ? copied : failed}
      </span>
    </span>
  );
}
