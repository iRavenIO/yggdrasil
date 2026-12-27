import { say } from '../say';
import { Command } from 'cmdk';
import { Dialog as Radix } from 'radix-ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { control, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { useReturnFocus } from '../dialog/use-return-focus';
import { byLabel, itemClass, Results } from '../picker/OptionList';
import { useControllable } from '../use-controllable';

export interface CommandItem {
  id: string;
  label: string;
  /** What it is, or where, beside the label. It is not searched. */
  detail?: string;
  /** Other words that find it, such as an id. */
  keywords?: string[];
  icon?: ReactNode;
  onSelect: () => void;
}

export interface CommandGroup {
  heading: string;
  items: CommandItem[];
}

export interface CommandMenuProps {
  groups: CommandGroup[];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** What is typed, for a page that looks further than the given items. */
  onQueryChange?: (query: string) => void;
  /** Ctrl with K, on a Mac Cmd with K, opens and closes it. */
  shortcut?: boolean;
  loading?: boolean;
  labels?: { title?: string; search?: string; empty?: string; loading?: string };
}

/** With another key held it belongs to the browser; Ctrl K on a Mac deletes to the end of the line. */
function isShortcut(event: KeyboardEvent) {
  const mac = /Mac|iP(hone|ad)/.test(navigator.userAgent);
  const [held, other] = mac ? [event.metaKey, event.ctrlKey] : [event.ctrlKey, event.metaKey];
  const plain = !other && !event.shiftKey && !event.altKey && !event.repeat;
  return event.key.toLowerCase() === 'k' && held && plain;
}

export function CommandMenu({
  groups,
  open,
  defaultOpen = false,
  onOpenChange,
  onQueryChange,
  shortcut = true,
  loading = false,
  labels,
}: CommandMenuProps) {
  const [shown, setShown] = useControllable(open, defaultOpen, onOpenChange);
  const focus = useReturnFocus();
  const list = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState('');
  const title = labels?.title ?? say('Command menu');

  useEffect(() => {
    if (!shortcut) return;
    const key = (event: KeyboardEvent) => {
      if (!isShortcut(event) || event.defaultPrevented) return;
      event.preventDefault();
      // Over another dialog it would lead away from what must be finished there.
      if (!shown && document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      setShown(!shown);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // Items that arrive for what was typed find nothing selected, so Enter would do nothing.
  useEffect(() => {
    const options = [...(list.current?.querySelectorAll('[cmdk-item]') ?? [])];
    if (options.some((option) => option.getAttribute('data-value') === selected)) return;
    const first = options[0]?.getAttribute('data-value');
    if (first) setSelected(first);
  });

  return (
    <Radix.Root open={shown} onOpenChange={setShown}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-scrim animate-appear md:p-4 max-md:pt-6">
          <Radix.Content
            {...focus}
            aria-describedby={undefined}
            className="flex w-(--width-dialog) max-w-full min-w-0 animate-rise flex-col rounded-dialog bg-surface-raised p-3 text-text shadow-dialog max-md:mt-auto max-md:w-full max-md:rounded-b-none"
          >
            <Radix.Title className="sr-only">{title}</Radix.Title>
            <Command
              ref={list}
              value={selected}
              onValueChange={setSelected}
              label={title}
              filter={byLabel}
              className="flex min-w-0 flex-col gap-1"
            >
              <Command.Input
                placeholder={labels?.search ?? say('Type to find')}
                {...(onQueryChange && { onValueChange: onQueryChange })}
                className={control}
              />
              <Results
                name={title}
                loading={loading}
                empty={labels?.empty ?? say('Nothing found')}
                wait={labels?.loading ?? say('Loading')}
              >
                {groups.map((group) => (
                  <Command.Group
                    key={group.heading}
                    heading={group.heading}
                    className="**:[[cmdk-group-heading]]:p-2 **:[[cmdk-group-heading]]:text-small **:[[cmdk-group-heading]]:text-text-muted"
                  >
                    {group.items.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={item.id}
                        keywords={[item.label, ...(item.keywords ?? [])]}
                        onSelect={() => {
                          setShown(false);
                          item.onSelect();
                        }}
                        className={cn(itemClass, 'justify-start')}
                      >
                        {item.icon}
                        <bdi className={wrap}>{item.label}</bdi>
                        {item.detail && (
                          <bdi
                            className={cn('ms-auto max-w-1/2 shrink-0 text-end', mutedText, wrap)}
                          >
                            {item.detail}
                          </bdi>
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Results>
            </Command>
          </Radix.Content>
        </Radix.Overlay>
      </Radix.Portal>
    </Radix.Root>
  );
}
