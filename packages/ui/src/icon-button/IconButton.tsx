import type { ReactNode } from 'react';
import { Button, type ButtonProps } from '../button/Button';
import { cn } from '../cn';

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'icon'> {
  /** The name for a screen reader, also shown on hover. */
  label: string;
  icon: ReactNode;
}

export function IconButton({
  label,
  icon,
  variant = 'quiet',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <Button
      {...rest}
      variant={variant}
      icon={icon}
      aria-label={label}
      title={label}
      className={cn('shrink-0', className)}
    />
  );
}
