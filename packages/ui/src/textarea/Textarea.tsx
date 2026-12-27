import type { ComponentProps } from 'react';
import { control } from '../classes';
import { cn } from '../cn';
import { useControl } from '../field/context';

export type TextareaProps = ComponentProps<'textarea'>;

export function Textarea({ className, ...rest }: TextareaProps) {
  const field = useControl(rest);
  return <textarea {...rest} {...field} className={cn(control, className)} />;
}
