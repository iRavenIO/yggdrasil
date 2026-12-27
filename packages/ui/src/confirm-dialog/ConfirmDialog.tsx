import { say } from '../say';
import { useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '../button/Button';
import { errorText } from '../classes';
import { Dialog } from '../dialog/Dialog';
import { Field } from '../field/Field';
import { Input } from '../input/Input';
import { useControllable } from '../use-controllable';

export interface ConfirmDialogProps {
  title: string;
  /** What will be lost. */
  description: ReactNode;
  /** The name of the thing; the member types it exactly. */
  name: string;
  /**
   * Called once per press. The dialog closes when it succeeds. When the promise is rejected the
   * dialog stays open and the caller says why in `error`.
   */
  onConfirm: () => void | Promise<unknown>;
  error?: string;
  trigger?: ReactElement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  labels?: {
    prompt?: (name: string) => string;
    confirm?: string;
    cancel?: string;
    close?: string;
    working?: string;
  };
}

export function ConfirmDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  trigger,
  title,
  description,
  name,
  onConfirm,
  error,
  labels,
}: ConfirmDialogProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const form = useId();
  const [typed, setTyped] = useState('');
  const [working, setWorking] = useState(false);
  // State is too late against two presses in one turn.
  const pressed = useRef(false);
  const matches = name !== '' && typed === name;

  const change = (next: boolean) => {
    if (pressed.current) return;
    setTyped('');
    setOpen(next);
  };
  const confirm = async () => {
    if (!matches || pressed.current) return;
    pressed.current = true;
    setWorking(true);
    try {
      await onConfirm();
      setTyped('');
      setOpen(false);
    } catch {
      // The caller shows the reason; the member may try again.
    } finally {
      pressed.current = false;
      setWorking(false);
    }
  };

  return (
    <Dialog
      keeps={false}
      {...(trigger && { trigger })}
      open={open}
      onOpenChange={change}
      title={title}
      description={description}
      footer={
        <>
          <Button disabled={working} onClick={() => change(false)}>
            {labels?.cancel ?? say('Cancel')}
          </Button>
          <Button
            type="submit"
            form={form}
            variant="danger"
            disabled={!matches}
            loading={working}
            {...(labels?.working !== undefined && { labels: { loading: labels.working } })}
          >
            {labels?.confirm ?? say('Delete')}
          </Button>
        </>
      }
      {...(labels?.close !== undefined && { labels: { close: labels.close } })}
    >
      <form
        id={form}
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        <Field label={labels?.prompt?.(name) ?? say('Type {{name}} to confirm', { name })}>
          <Input
            value={typed}
            readOnly={working}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
          />
        </Field>
        {error !== undefined && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
