import { say } from '../say';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Button } from '../button/Button';
import { InCard } from '../card/in-card';
import { cn } from '../cn';
import { wrap } from '../classes';
import { usePhone } from '../popover/Popover';
import { Drawer } from '../drawer/Drawer';

export interface SidePanelProps {
  /** The heading of the panel, and the words of the button that opens it. */
  title: string;
  panel: ReactNode;
  /** What the panel belongs to. */
  children: ReactNode;
  /** Both halves are as wide. Else the panel is the narrow one. */
  even?: boolean;
  /** Where the panel is closed: whether it is open now. Left out, only its button opens it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** On a phone it is a sheet at the bottom too, for a panel that says what was chosen in the part. */
  sheet?: boolean;
  /** The part shows a PanelButton itself. */
  buttonInside?: boolean;
  labels?: { close?: string };
}

const onResize = (tell: () => void) => {
  window.addEventListener('resize', tell);
  return () => window.removeEventListener('resize', tell);
};
/** Whether the panel is closed at this width (tokens.css says where). */
const isClosed = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() === '1';

const Opener = createContext<ReactNode>(null);

/** The button that opens the closed panel, for the head of a card of the part; nothing beside it. */
export const PanelButton = () => useContext(Opener);

/**
 * A part of a page with a panel beside it. From 760 to 1179 there is no room: the panel is closed and
 * opens with a button. On a phone it stands under the part, in the one column of the page, or with
 * `sheet` opens at the bottom.
 */
export function SidePanel(props: SidePanelProps) {
  const {
    title,
    panel,
    children,
    even = false,
    buttonInside = false,
    sheet = false,
    labels,
  } = props;
  const heading = useId();
  const phone = usePhone();
  const closed = useSyncExternalStore(onResize, isClosed) || (sheet && phone);
  const [own, setOwn] = useState(false);
  const open = props.open ?? own;
  const setOpen = (to: boolean) => {
    setOwn(to);
    props.onOpenChange?.(to);
  };
  // Beside the part nothing is open, so a window made narrower later does not open it.
  useEffect(() => {
    if (!closed && open) setOpen(false);
  });
  const opener = (
    <Button className="self-end" onClick={() => setOpen(true)}>
      {title}
    </Button>
  );
  return (
    <div
      className={cn(
        'grid min-w-0 grid-cols-1 items-start gap-4',
        even ? 'wide:grid-cols-2' : 'wide:grid-cols-(--columns-effect)',
      )}
    >
      {/* The part keeps its place in the tree, so that a form is not lost when the window changes. */}
      <div className="flex min-w-0 flex-col gap-4">
        {closed && !buttonInside && opener}
        <Opener value={closed ? opener : null}>
          <div className="flex min-w-0 flex-col gap-4">{children}</div>
        </Opener>
      </div>
      {closed ? (
        <Drawer
          title={title}
          open={open}
          onOpenChange={setOpen}
          labels={{ close: labels?.close ?? say('Close') }}
        >
          <div className="flex min-w-0 flex-col gap-4">{panel}</div>
        </Drawer>
      ) : (
        <aside
          aria-labelledby={heading}
          className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-4 [--ground:var(--color-card)] wide:sticky wide:top-4 wide:max-h-(--height-beside) wide:overflow-y-auto"
        >
          <h2 id={heading} className={cn('font-semibold', wrap)}>
            {title}
          </h2>
          <InCard value={true}>{panel}</InCard>
        </aside>
      )}
    </div>
  );
}
