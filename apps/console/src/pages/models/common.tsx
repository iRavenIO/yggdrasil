// What the pages of models share: a form in a dialog, the refusals of a write, a delete.
import { Button, ConfirmDialog, Dialog, Drawer } from '@iraven/odin-ui';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { detail, errorText } from '../../api/errors';
import { useRefresh } from '../../api/hooks/huginn';
import { Failure } from '../access/common';
import { DialogBody, DialogFoot } from '../access/DialogForm';

/** One write at a time; what it was refused for. The lists are asked again after it. */
export function useWrite() {
  const refresh = useRefresh();
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState(false);
  // State is too late against two presses in one turn.
  const pressed = useRef(false);
  const run = async (write: () => Promise<unknown>) => {
    if (pressed.current) return false;
    pressed.current = true;
    setWorking(true);
    setError(undefined);
    try {
      await write();
      return true;
    } catch (failed) {
      setError(failed);
      return false;
    } finally {
      // After a refusal too: somebody else may have changed the list.
      void refresh();
      pressed.current = false;
      setWorking(false);
    }
  };
  return { error, working, run };
}

/** The words for a field the server refused, to be shown at that field. */
export function useFieldError(error: unknown) {
  const { i18n } = useTranslation();
  return (field: string) =>
    error instanceof ApiError && detail(error.details, 'field') === field
      ? errorText(i18n, error)
      : undefined;
}

function uses(details: unknown): { kind: string; id: string }[] {
  if (typeof details !== 'object' || details === null || !('used_by' in details)) return [];
  const list: unknown = details.used_by;
  if (!Array.isArray(list)) return [];
  return list.map((one: unknown) => ({ kind: detail(one, 'kind'), id: detail(one, 'id') }));
}

/** Why a write was refused: a change by somebody else, what uses it, or the server's words. */
export function Refusal({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!(error instanceof ApiError)) return <Failure error={error} />;
  const used = error.code === 'in_use' ? uses(error.details) : [];
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {error.code === 'version_conflict' && (
        <p className="text-body text-danger">{t('page.catalogue.conflict')}</p>
      )}
      <Failure error={error} />
      {used.length > 0 && (
        <ul aria-label={t('page.catalogue.usedBy')} className="text-body">
          {used.map((one) => (
            <li key={one.id} className="wrap-anywhere">
              {t('page.catalogue.use', { kind: one.kind, id: one.id })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FormDialog({
  title,
  action,
  tries = false,
  onClose,
  onSubmit,
  blocked = false,
  side = false,
  children,
}: {
  title: string;
  action: string;
  /** The dialog only tries something out: what is typed in it is not saved. */
  tries?: boolean;
  onClose: () => void;
  /** Answers true when the write was made. */
  onSubmit: () => Promise<boolean>;
  blocked?: boolean;
  /** A drawer at the side instead of a dialog in the middle. */
  side?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [working, setWorking] = useState(false);
  const Box = side ? Drawer : Dialog;
  return (
    <Box
      open
      onOpenChange={() => !working && onClose()}
      title={title}
      labels={{ close: t('common.cancelClose') }}
    >
      <form
        {...(tries && { 'data-stays': true })}
        className="flex min-w-0 flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (blocked || working) return;
          setWorking(true);
          void onSubmit().then((done) => {
            setWorking(false);
            if (done) onClose();
          });
        }}
      >
        <DialogBody>{children}</DialogBody>
        <DialogFoot onClose={onClose} disabled={working}>
          <Button type="submit" variant="primary" loading={working} disabled={blocked}>
            {action}
          </Button>
        </DialogFoot>
      </form>
    </Box>
  );
}

interface DeleteProps {
  name: string;
  text: string;
  onDelete: () => Promise<void>;
  onDone?: () => void;
}

/** The button and its question. */
export function Delete({
  variant = 'quiet',
  ...rest
}: DeleteProps & { variant?: 'quiet' | 'danger' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        aria-label={t('page.catalogue.deleteOf', { name: rest.name })}
        onClick={() => setOpen(true)}
      >
        {t('page.catalogue.delete')}
      </Button>
      {open && <DeleteDialog {...rest} onClose={() => setOpen(false)} />}
    </>
  );
}

export function DeleteDialog({
  name,
  text,
  onDelete,
  onDone,
  onClose,
}: DeleteProps & { onClose: () => void }) {
  const { t } = useTranslation();
  const write = useWrite();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('page.catalogue.deleteOf', { name })}
      description={
        <>
          {text}
          <Refusal error={write.error} />
        </>
      }
      name={name}
      onConfirm={async () => {
        let failed: unknown;
        const done = await write.run(() =>
          onDelete().catch((error: unknown) => {
            failed = error;
            throw error;
          }),
        );
        // The dialog stays open on a refusal, which is thrown to it.
        if (!done) throw failed;
        onDone?.();
      }}
      labels={{
        prompt: (what) => t('common.typeToConfirm', { name: what }),
        confirm: t('page.catalogue.delete'),
        cancel: t('common.cancel'),
        close: t('common.cancel'),
      }}
    />
  );
}

/** A whole number typed as text; nothing when it is not one. */
export function whole(text: string): number | undefined {
  const value = text.trim();
  return /^\d{1,15}$/.test(value) ? Number(value) : undefined;
}
