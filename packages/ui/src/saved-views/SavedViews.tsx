import { say } from '../say';
import { Bookmark, Loader2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../button/Button';
import { Checkbox } from '../checkbox/Checkbox';
import { errorText, mutedText, wrap } from '../classes';
import { ConfirmDialog, type ConfirmDialogProps } from '../confirm-dialog/ConfirmDialog';
import { Field } from '../field/Field';
import { IconButton } from '../icon-button/IconButton';
import { Input } from '../input/Input';
import { Popover } from '../popover/Popover';

/** A saved filter with a name and its owner. */
export interface SavedView<F = string> {
  id: string;
  name: string;
  filter: F;
  shared: boolean;
  owner: string;
}

export interface SavedViewsProps<F> {
  views: SavedView<F>[];
  /** The id of the member; only the owner deletes. */
  me: string;
  onOpen: (view: SavedView<F>) => void;
  /** The caller adds the filter and the page it shows now. A rejected promise keeps the name. */
  onSave: (view: { name: string; shared: boolean }) => void | Promise<unknown>;
  onDelete: (view: SavedView<F>) => void | Promise<unknown>;
  loading?: boolean;
  disabled?: boolean;
  /** Why the last write failed. */
  error?: string;
  defaultOpen?: boolean;
  labels?: {
    views?: string;
    loading?: string;
    empty?: string;
    shared?: string;
    name?: string;
    share?: string;
    save?: string;
    delete?: (name: string) => string;
    deleteText?: (name: string) => string;
    confirm?: ConfirmDialogProps['labels'];
  };
}

export function SavedViews<F = string>({
  views,
  me,
  onOpen,
  onSave,
  onDelete,
  loading = false,
  disabled = false,
  error,
  defaultOpen = false,
  labels,
}: SavedViewsProps<F>) {
  const [open, setOpen] = useState(defaultOpen);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doomed, setDoomed] = useState<SavedView<F>>();
  const title = labels?.views ?? say('Saved views');
  const remove = labels?.delete ?? ((view: string) => say('Delete {{view}}', { view }));

  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), shared });
      setName('');
      setShared(false);
    } catch {
      // The caller says why in `error`.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Popover
        align="end"
        label={title}
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button
            disabled={disabled}
            className="md:max-wide:gap-0! md:max-wide:px-2!"
            title={title}
            icon={<Bookmark aria-hidden className="size-4 shrink-0" />}
          >
            <span className="md:max-wide:sr-only">{title}</span>
          </Button>
        }
      >
        <div className="flex min-w-0 flex-col gap-3">
          {loading ? (
            <p role="status" className="flex items-center gap-2">
              <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />
              <span className={wrap}>{labels?.loading ?? say('Loading')}</span>
            </p>
          ) : views.length === 0 ? (
            <p className={mutedText}>{labels?.empty ?? say('No saved views')}</p>
          ) : (
            <ul className="flex max-h-(--height-list) min-w-0 flex-col gap-1 overflow-y-auto">
              {views.map((view) => (
                <li key={view.id} className="flex min-w-0 flex-wrap items-center gap-x-2">
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setOpen(false);
                      onOpen(view);
                    }}
                  >
                    {view.name}
                  </Button>
                  <span className="grow text-small text-text-muted">
                    {view.shared && (labels?.shared ?? say('Shared'))}
                  </span>
                  {view.owner === me && (
                    <IconButton
                      label={remove(view.name)}
                      icon={<Trash2 aria-hidden className="size-4" />}
                      onClick={() => {
                        setOpen(false);
                        setDoomed(view);
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex min-w-0 flex-col items-start gap-2 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="w-full min-w-0">
              <Field label={labels?.name ?? say('Name of this view')}>
                <Input value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
            </div>
            <Checkbox
              label={labels?.share ?? say('Share with everyone who sees this page')}
              checked={shared}
              onCheckedChange={(on) => setShared(on === true)}
            />
            {error !== undefined && (
              <p role="alert" className={errorText}>
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" loading={saving} disabled={!name.trim()}>
              {labels?.save ?? say('Save view')}
            </Button>
          </form>
        </div>
      </Popover>
      {doomed && (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setDoomed(undefined);
          }}
          title={remove(doomed.name)}
          description={
            labels?.deleteText?.(doomed.name) ??
            say('The saved view {{name}} will be lost.', { name: doomed.name })
          }
          name={doomed.name}
          onConfirm={() => onDelete(doomed)}
          {...(error !== undefined && { error })}
          {...(labels?.confirm && { labels: labels.confirm })}
        />
      )}
    </>
  );
}
