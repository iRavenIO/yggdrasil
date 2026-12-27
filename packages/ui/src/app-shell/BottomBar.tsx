import { say } from '../say';
import { LayoutGrid, Search } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { chosen, focusRing } from '../classes';
import { cn } from '../cn';
import type { SidebarItem } from '../sidebar/Sidebar';
import { NavMenu } from './NavMenu';

export interface BottomBarProps {
  /** The places that are used most, in their order. What does not fit is under "All". */
  items: SidebarItem[];
  /** Opens the command menu. */
  onSearch?: () => void;
  /** All places: the same navigation as the sidebar. */
  children: ReactNode;
  renderLink?: (item: SidebarItem, children: ReactNode) => ReactElement;
  /** The open place is not in the bar: "All" is chosen, since it is under it. */
  elsewhere?: boolean;
  labels?: { nav?: string; search?: string; all?: string; close?: string };
}

/** Five are as many as a thumb can tell apart; "All" is always one of them. */
const most = 5;

const place = (current = false) =>
  cn(
    'relative flex min-h-(--space-bottom-bar) w-full min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-card text-center text-small transition-colors duration-fast wrap-anywhere [&>svg]:size-(--size-icon) [&>svg]:shrink-0',
    current ? `${chosen} [&>svg]:text-primary-on-surface` : 'text-text-muted [&>svg]:text-text-3',
    focusRing,
  );

/** The places on a phone, at the bottom of the window. */
export function BottomBar({
  items,
  onSearch,
  children,
  renderLink,
  elsewhere,
  labels,
}: BottomBarProps) {
  const shown = items.slice(0, most - (onSearch ? 2 : 1));
  return (
    <nav aria-label={labels?.nav ?? say('Shortcuts')} className="bg-frame p-1 text-text">
      <ul className="flex min-w-0 gap-1">
        {shown.map((item) => {
          const content = (
            <>
              {item.icon}
              <span>{item.label}</span>
              {item.badge != null && item.badge !== false && (
                <span className="absolute start-1/2 top-1 ms-3 min-h-4 min-w-4 rounded-full bg-chosen px-1 text-small leading-4 font-semibold text-text">
                  {item.badge}
                </span>
              )}
            </>
          );
          const shared = {
            'aria-current': item.current ? ('page' as const) : undefined,
            className: place(item.current),
          };
          return (
            <li key={item.id} className="flex min-w-0 flex-1">
              {renderLink ? (
                <Slot.Root {...shared}>{renderLink(item, content)}</Slot.Root>
              ) : (
                <a href={item.href} {...shared}>
                  {content}
                </a>
              )}
            </li>
          );
        })}
        {onSearch && (
          <li className="flex min-w-0 flex-1">
            <button type="button" className={place()} onClick={onSearch}>
              <Search aria-hidden />
              {labels?.search ?? say('Search')}
            </button>
          </li>
        )}
        <li className="flex min-w-0 flex-1 *:flex *:min-w-0 *:flex-1">
          <NavMenu
            labels={{ button: labels?.all ?? say('All'), close: labels?.close ?? say('Close') }}
            trigger={
              <button
                type="button"
                className={place(elsewhere)}
                {...(elsewhere && { 'aria-current': true })}
              >
                <LayoutGrid aria-hidden />
                {labels?.all ?? say('All')}
              </button>
            }
          >
            {children}
          </NavMenu>
        </li>
      </ul>
    </nav>
  );
}
