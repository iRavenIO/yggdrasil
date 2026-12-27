import { say } from '../say';
import { ChevronRight } from 'lucide-react';
import type { ReactElement } from 'react';
import { wrap } from '../classes';
import { cn } from '../cn';
import { Link } from '../link/Link';

export interface Crumb {
  id: string;
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  /** From the top down; the last one is the present page, unless linkLast is set. */
  items: Crumb[];
  /** The items lead to the present page and do not hold it: all of them are links. */
  linkLast?: boolean;
  /** For the link of a router: an element that takes the label as its child. */
  renderLink?: (item: Crumb) => ReactElement;
  labels?: { nav?: string };
}

export function Breadcrumbs({ items, linkLast, renderLink, labels }: BreadcrumbsProps) {
  return (
    <nav aria-label={labels?.nav ?? say('Breadcrumbs')}>
      <ol className="flex min-w-0 flex-wrap items-center gap-2 text-small">
        {items.map((item, index) => {
          const last = !linkLast && index === items.length - 1;
          return (
            <li key={item.id} className="flex min-w-0 items-center gap-2">
              {index > 0 && (
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 text-text-muted rtl:rotate-180"
                />
              )}
              {!last && renderLink ? (
                <Link asChild>{renderLink(item)}</Link>
              ) : !last && item.href !== undefined ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span
                  aria-current={last ? 'page' : undefined}
                  className={cn('text-text-muted', wrap)}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
