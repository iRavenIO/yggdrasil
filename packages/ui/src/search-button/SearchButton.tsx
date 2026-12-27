import { say } from '../say';
import type { ComponentProps } from 'react';
import { Search } from 'lucide-react';
import { buttonShape } from '../button/Button';
import { cn } from '../cn';

export interface SearchButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  label?: string;
  /** The keys that do the same, as this computer names them. */
  keys?: string;
}

/** Looks like a field and opens the command menu. In the rail only its icon is seen. */
export function SearchButton({
  label = say('Search or go to'),
  keys,
  className,
  ...rest
}: SearchButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      aria-haspopup="dialog"
      className={cn(
        buttonShape,
        'w-full px-4 border-line-control bg-field font-regular text-text-muted hover:bg-quiet-hover md:max-lg:px-0',
        className,
      )}
    >
      <Search aria-hidden className="hidden size-4 shrink-0 md:max-lg:block" />
      <span className="min-w-0 wrap-anywhere md:max-lg:sr-only">{label}</span>
      {keys !== undefined && (
        <kbd aria-hidden className="shrink-0 font-sans text-small text-text-muted md:max-lg:hidden">
          {keys}
        </kbd>
      )}
    </button>
  );
}
