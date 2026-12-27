import { Separator } from 'radix-ui';
import { cn } from '../cn';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  /** False when the line separates things for a screen reader too. */
  decorative?: boolean;
  className?: string;
}

export function Divider({
  orientation = 'horizontal',
  decorative = true,
  className,
}: DividerProps) {
  return (
    <Separator.Root
      orientation={orientation}
      decorative={decorative}
      className={cn(
        'shrink-0 border-border',
        orientation === 'horizontal' ? 'w-full border-t' : 'self-stretch border-s',
        className,
      )}
    />
  );
}
