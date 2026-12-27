import { say } from '../say';
import { Slot } from 'radix-ui';
import { useId, type ReactElement, type ReactNode } from 'react';
import { chosen, focusRing, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { Loading } from '../section/Loading';
import { Tooltip } from '../tooltip/Tooltip';

export interface SidebarItem {
  id: string;
  label: string;
  href: string;
  icon?: ReactNode;
  current?: boolean;
  /** A small figure at the end of the item, part of its name. */
  badge?: ReactNode;
}

export interface SidebarGroup {
  id: string;
  label?: string;
  items: SidebarItem[];
}

export interface SidebarProps {
  groups: SidebarGroup[];
  /** For the link of a router: an element that takes the icon and the label as its children. */
  renderLink?: (item: SidebarItem, children: ReactNode) => ReactElement;
  loading?: boolean;
  /** Above the list and outside its landmark: the name of the installation, the search. */
  header?: ReactNode;
  /** At the bottom: the account. */
  footer?: ReactNode;
  labels?: { nav?: string; loading?: string; empty?: string };
}

/** Where the shell makes it a rail, only the icons are seen (tokens.css says where). */
const isRail = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--rail').trim() === '1';

/**
 * The places. The chosen one has a ground of its own; only its icon takes the colour. In the rail of a narrow window each name is there for a screen
 * reader and is seen on hover and focus.
 */
export function Sidebar({ groups, renderLink, loading, header, footer, labels }: SidebarProps) {
  const id = useId();
  return (
    <div className="flex h-full min-w-0 flex-col gap-3 bg-frame p-3 text-text md:max-lg:px-2">
      {header}
      <nav aria-label={labels?.nav ?? say('Main')} className="flex min-w-0 grow flex-col gap-1">
        {loading ? (
          <Loading label={labels?.loading ?? say('Loading')} />
        ) : groups.length === 0 ? (
          <p className={mutedText}>{labels?.empty ?? say('No pages')}</p>
        ) : (
          groups.map((group) => (
            <div key={group.id}>
              {group.label !== undefined && (
                <p
                  id={`${id}-${group.id}`}
                  className={cn('px-3 pt-3 pb-1 font-semibold md:max-lg:sr-only', mutedText)}
                >
                  {group.label}
                </p>
              )}
              <ul
                aria-labelledby={group.label === undefined ? undefined : `${id}-${group.id}`}
                className="flex flex-col gap-1"
              >
                {group.items.map((item) => {
                  const children = (
                    <>
                      {item.icon}
                      <span className={cn(wrap, 'md:max-lg:sr-only')}>{item.label}</span>
                      {item.badge != null && item.badge !== false && (
                        <span className="ms-auto min-h-4 min-w-4 shrink-0 rounded-full bg-chosen px-1 text-center text-small leading-4 font-semibold text-text md:max-lg:absolute md:max-lg:-end-1 md:max-lg:-top-1">
                          {item.badge}
                        </span>
                      )}
                    </>
                  );
                  const shared = {
                    'aria-current': item.current ? ('page' as const) : undefined,
                    className: cn(
                      'relative flex min-h-control min-w-0 items-center gap-3 rounded-full px-3 py-1 text-body transition-colors duration-fast md:max-lg:justify-center md:max-lg:px-0 [&>svg]:size-(--size-icon) [&>svg]:shrink-0',
                      item.current
                        ? `${chosen} [&>svg]:text-primary-on-surface`
                        : 'font-medium text-text-muted hover:bg-quiet-hover hover:text-text active:bg-quiet-pressed [&>svg]:text-text-3',
                      focusRing,
                    ),
                  };
                  return (
                    <li key={item.id}>
                      <Tooltip side="right" when={isRail} content={item.label}>
                        {renderLink ? (
                          <Slot.Root {...shared}>{renderLink(item, children)}</Slot.Root>
                        ) : (
                          <a href={item.href} {...shared}>
                            {children}
                          </a>
                        )}
                      </Tooltip>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </nav>
      {footer}
    </div>
  );
}
