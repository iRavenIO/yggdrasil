import { Skeleton } from '../skeleton/Skeleton';

/** The words and the shape of a part that is not there yet. */
export function Loading({ label }: { label: string }) {
  return <Skeleton label={label} />;
}
