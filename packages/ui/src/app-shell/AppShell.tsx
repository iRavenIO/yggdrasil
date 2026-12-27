import { say } from '../say';
import { useId, type ReactNode } from 'react';
import { focusRing } from '../classes';
import { cn } from '../cn';

export interface AppShellProps {
  sidebar: ReactNode;
  topBar?: ReactNode;
  /** Below the medium width, in place of the sidebar: held at the bottom of the window. */
  bottomBar?: ReactNode;
  /** One StatusLine for states of the whole installation, under the top bar. */
  banners?: ReactNode;
  children: ReactNode;
  labels?: { skip?: string };
}

/**
 * The frame of the console. From 760 to 899 the sidebar is a rail of icons. Below that it is not
 * shown: give a BottomBar, or a top bar with a NavMenu, with the same places.
 */
export function AppShell({ sidebar, topBar, bottomBar, banners, children, labels }: AppShellProps) {
  const main = useId();
  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-background text-text">
      <a
        href={`#${main}`}
        onClick={(event) => {
          // A router reads the address; the jump must not change it.
          event.preventDefault();
          document.getElementById(main)?.focus();
        }}
        className={cn(
          'sr-only rounded-row bg-surface-raised focus:not-sr-only focus:px-3 focus:py-2',
          focusRing,
        )}
      >
        {labels?.skip ?? say('Skip to content')}
      </a>
      {topBar}
      <div className="flex min-w-0 grow">
        {/* The ground goes on to the end of a long page, the places stay in the window. */}
        <div className="hidden w-(--width-sidebar) shrink-0 bg-frame md:block md:max-lg:w-(--width-rail)">
          <div className="sticky top-0 h-dvh overflow-y-auto">{sidebar}</div>
        </div>
        <div className="flex min-w-0 grow flex-col">
          {/* The line keeps its place when nothing is said: a title is at one height in every view. */}
          <div className="flex h-6 min-w-0 items-center px-4 *:max-w-(--width-page) *:grow md:px-6">
            {banners}
          </div>
          <main id={main} tabIndex={-1} className="min-w-0 grow px-4 pt-2 pb-4 md:px-6 md:pb-6">
            <div className="max-w-(--width-page)">{children}</div>
          </main>
        </div>
      </div>
      {bottomBar != null && (
        <div className="sticky bottom-0 z-30 bg-frame md:hidden">{bottomBar}</div>
      )}
    </div>
  );
}
