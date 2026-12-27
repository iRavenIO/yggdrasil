import { say } from '../say';
import { Button } from '../button/Button';
import { mutedText } from '../classes';

/** Under a list that shows a part of what it holds: how much that is, and a way to all of it. */
export function Part({
  words,
  whole,
  onWhole,
  labels,
}: {
  /** "16 of 51 steps". */
  words: string;
  /** All of it is shown now. */
  whole: boolean;
  onWhole?: (whole: boolean) => void;
  labels?: { all?: string | undefined; fewer?: string | undefined };
}) {
  return (
    <div data-part className="flex min-h-control min-w-0 items-center justify-between gap-3">
      <span className={mutedText}>{whole ? null : words}</span>
      {onWhole && (
        <Button
          variant="quiet"
          className="-me-4"
          aria-expanded={whole}
          onClick={() => onWhole(!whole)}
        >
          {whole ? (labels?.fewer ?? say('Show fewer')) : (labels?.all ?? say('Show all'))}
        </Button>
      )}
    </div>
  );
}
