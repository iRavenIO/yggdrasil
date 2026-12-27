import type { ComponentProps } from 'react';
import { control } from '../classes';
import { cn } from '../cn';
import { useControl } from '../field/context';

export type InputProps = ComponentProps<'input'>;

export function Input({ className, ...rest }: InputProps) {
  const field = useControl(rest);
  return <input {...rest} {...field} className={cn(control, className)} />;
}
