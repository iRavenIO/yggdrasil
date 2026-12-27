import { say } from '../say';

export type Tone = 'info' | 'success' | 'warning' | 'danger';

// The word is for a screen reader, so that the tone is not told by colour and shape alone.
export const tones: Record<Tone, { word: () => string; text: string; ground: string }> = {
  info: { word: () => say('Information'), text: 'text-info', ground: 'bg-info-subtle' },
  success: { word: () => say('Success'), text: 'text-success', ground: 'bg-success-subtle' },
  warning: { word: () => say('Warning'), text: 'text-warning', ground: 'bg-warning-subtle' },
  danger: { word: () => say('Error'), text: 'text-danger', ground: 'bg-danger-subtle' },
};
