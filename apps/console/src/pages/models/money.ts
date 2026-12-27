// Amounts are whole credits (a millionth of a dollar), written as dollars without floating point.
import { formatDollars } from '@iraven/odin-ui';

export const priceText = (credits: number) => `$${formatDollars(credits)}`;

export const units = [
  'input_token',
  'cached_input_token',
  'cache_write_token',
  'output_token',
  'reasoning_token',
  'image',
  'audio_second',
  'video_second',
  'character',
  'request',
];

/** How many units a price is typed for, as price lists give it. */
export const usualPer = (unit: string) =>
  unit.endsWith('_token') || unit === 'character' ? 1_000_000 : 1;
