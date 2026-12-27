// What DatePicker and DateRangePicker share: the fields to type in, and the button of the calendar.
import { CalendarDays } from 'lucide-react';
import { Popover as Radix } from 'radix-ui';
import { Fragment, useContext, useId, type ReactNode } from 'react';
import { errorText, floating } from '../classes';
import { cn } from '../cn';
import { FieldContext } from '../field/context';
import { IconButton } from '../icon-button/IconButton';
import { Input } from '../input/Input';

export interface Box {
  /** The name of this end of a range; nothing for a single day. */
  name?: string;
  text: string;
  invalid: boolean;
  onText: (text: string) => void;
}

export interface DateFieldProps {
  boxes: Box[];
  id?: string | undefined;
  'aria-label'?: string | undefined;
  disabled?: boolean | undefined;
  /** The name of the calendar and of its button. */
  calendar: string;
  /** How a day may be written, for a screen reader. */
  example: string;
  /** What is chosen, in words: said when it changes. */
  said: string;
  error: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The focus left a box, or Enter was pressed in it. Tells whether what is typed can be taken. */
  onLook: (left: boolean) => boolean;
  children: ReactNode;
}

/** Puts the focus on the day, not on the first button, and moves nothing but the panel. */
function focusDay(event: Event) {
  event.preventDefault();
  const day = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
    '[role="gridcell"] [tabindex="0"]',
  );
  day?.focus({ preventScroll: true });
  // On a low screen the panel gets its height a moment later, and the day may lie under its edge.
  const panel = event.currentTarget as HTMLElement;
  requestAnimationFrame(() => {
    if (!day?.isConnected) return;
    const under = day.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom;
    if (under > 0) panel.scrollTop += under + parseInt(getComputedStyle(panel).paddingBottom, 10);
  });
}

export function DateField({
  boxes,
  id,
  disabled,
  calendar,
  example,
  said,
  error,
  open,
  onOpenChange,
  onLook,
  children,
  ...rest
}: DateFieldProps) {
  const field = useContext(FieldContext);
  const own = useId();
  const label = rest['aria-label'];
  const title = label || !field ? `${own}-name` : field.labelId;
  const described = `${own}-example${error ? ` ${own}-error` : ''}`;
  const several = boxes.length > 1;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {(label || !field) && (
        <span id={`${own}-name`} hidden>
          {label}
        </span>
      )}
      <Radix.Root open={open} onOpenChange={onOpenChange}>
        <Radix.Anchor asChild>
          <div
            {...(several && { role: 'group', 'aria-labelledby': title })}
            className={cn(
              'flex w-(--width-field) max-w-full min-w-0 items-center gap-1',
              several && 'max-md:w-full',
            )}
            onBlur={(event) => {
              if (!open) onLook(!event.currentTarget.contains(event.relatedTarget));
            }}
          >
            {boxes.map((box, at) => (
              <Fragment key={box.name ?? 'day'}>
                {at > 0 && <span aria-hidden>–</span>}
                <Input
                  // A label leads to the first box.
                  {...((at > 0 || id) && { id: at > 0 ? `${own}-${at}` : id })}
                  // Two ends of a range just fit beside the button on a narrow phone.
                  className={cn('flex-1', several && 'ps-2! pe-0! md:px-3!')}
                  // The text goes as its own letters do: "22 Dec 2026" also on a page from the right.
                  dir="auto"
                  autoComplete="off"
                  disabled={disabled}
                  value={box.text}
                  placeholder={box.name}
                  aria-labelledby={box.name ? `${title} ${own}-${at}-name` : title}
                  aria-describedby={described}
                  aria-invalid={box.invalid || undefined}
                  onChange={(event) => box.onText(event.target.value)}
                  onKeyDown={(event) => {
                    // A form is not sent with a day that is wrong.
                    if (event.key === 'Enter' && !onLook(true)) event.preventDefault();
                  }}
                />
                {box.name && (
                  <span id={`${own}-${at}-name`} hidden>
                    {box.name}
                  </span>
                )}
              </Fragment>
            ))}
            <Radix.Trigger asChild>
              <IconButton
                variant="secondary"
                id={`${own}-calendar`}
                label={calendar}
                aria-labelledby={`${own}-calendar ${title}`}
                icon={<CalendarDays aria-hidden className="size-4 shrink-0" />}
                disabled={disabled}
              />
            </Radix.Trigger>
          </div>
        </Radix.Anchor>
        <Radix.Portal>
          <Radix.Content
            align="start"
            aria-label={calendar}
            onOpenAutoFocus={focusDay}
            className={cn(
              floating,
              'text-body max-h-(--radix-popover-content-available-height) w-(--width-popover) overflow-y-auto p-2',
            )}
          >
            {children}
          </Radix.Content>
        </Radix.Portal>
      </Radix.Root>
      <span id={`${own}-example`} hidden>
        {example}
      </span>
      <p role="status" className="sr-only">
        {said}
      </p>
      {error && (
        <p id={`${own}-error`} role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
