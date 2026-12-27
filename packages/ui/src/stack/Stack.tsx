import type { ComponentProps } from 'react';
import { cn } from '../cn';

export type Gap = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface StackProps extends ComponentProps<'div'> {
  direction?: 'column' | 'row';
  gap?: Gap;
  align?: 'start' | 'center' | 'end' | 'stretch';
}

const gaps: Record<Gap, string> = {
  1: 'gap-1',
  2: 'gap-2',
  3: 'gap-3',
  4: 'gap-4',
  5: 'gap-5',
  6: 'gap-6',
  7: 'gap-7',
  8: 'gap-8',
};
const aligns = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch',
};

/** A column, or a row that wraps, with one space between its children. */
export function Stack({ direction = 'column', gap = 4, align, className, ...rest }: StackProps) {
  return (
    <div
      {...rest}
      className={cn(
        'flex min-w-0',
        direction === 'row' ? 'flex-row flex-wrap' : 'flex-col',
        gaps[gap],
        align && aligns[align],
        className,
      )}
    />
  );
}
