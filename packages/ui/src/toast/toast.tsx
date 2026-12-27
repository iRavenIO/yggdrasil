import { toast as sonner } from 'sonner';
import { tones, type Tone } from '../banner/tones';
import { toneIcons } from './Toaster';

export interface ToastMessage {
  title: string;
  text?: string;
  tone?: Tone;
  /** The word for the tone, read out before the title. */
  toneLabel?: string;
  id?: string;
  /** One thing to do about it, such as undo. The message then stays until it is closed. */
  action?: { label: string; onClick: () => void };
}

/** Says what happened. A failure or a message with an action stays until it is closed. */
export function toast({ title, text, tone = 'info', toneLabel, id, action }: ToastMessage) {
  return sonner(
    <>
      <span className="sr-only">{toneLabel ?? tones[tone].word()}: </span>
      {title}
    </>,
    {
      description: text,
      icon: toneIcons[tone],
      ...(id !== undefined && { id }),
      ...((tone === 'danger' || action) && { duration: Infinity }),
      ...(action && { action: { label: action.label, onClick: () => action.onClick() } }),
    },
  );
}

export const dismissToast = (id?: string | number) => sonner.dismiss(id);
