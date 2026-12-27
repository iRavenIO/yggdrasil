import { locale } from '../../locale';
// A time in one form on every page of Settings and Data: the day and the clock, without seconds.
// Which order they have is the reader's own; the exact time stands in the element.
export const moment = (value: string | Date) => {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(at);
};

export function Moment({ at }: { at: string }) {
  const date = new Date(at);
  return (
    <time
      dateTime={at}
      title={Number.isNaN(date.getTime()) ? undefined : date.toISOString()}
      className="tabular-nums"
    >
      {moment(at)}
    </time>
  );
}

/** The title of a card or a part, larger than the label of a field. */
export const titled = '[&>div:first-child_:is(h2,h3)]:text-lead';
