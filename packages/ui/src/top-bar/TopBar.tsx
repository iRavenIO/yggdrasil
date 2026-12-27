import type { ReactNode } from 'react';

export interface TopBarProps {
  /** The logo and the name of the installation. */
  start?: ReactNode;
  /** The command menu. */
  center?: ReactNode;
  /** Alerts, theme, the member's menu. */
  end?: ReactNode;
}

export function TopBar({ start, center, end }: TopBarProps) {
  return (
    <header className="flex w-full min-w-0 flex-wrap items-center gap-3 border-b border-border bg-frame px-4 py-2 text-text">
      <div className="flex min-w-0 items-center gap-2">{start}</div>
      <div className="flex min-w-0 grow justify-center">{center}</div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{end}</div>
    </header>
  );
}
