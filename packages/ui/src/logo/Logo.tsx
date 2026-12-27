import { cn } from '../cn';
import { beak, bird, letters } from './drawing';

export interface LogoProps {
  /** The logo of the customer. Without one Odin's own is drawn. */
  src?: string | undefined;
  /** The same for the dark theme. Without it `src` stands in both. */
  srcDark?: string | undefined;
  /** What a screen reader says. Leave it out where the name stands beside the logo. */
  label?: string;
  /** Odin's logo as the raven alone, or with the name. */
  shape?: 'raven' | 'full';
  /** For a height of up to 32: the drawing with the thicker line. */
  small?: boolean;
  className?: string;
}

const line = { small: 27, usual: 15 };

function Raven({ width }: { width: number }) {
  return (
    <g
      fill="none"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="stroke-logo-line"
    >
      <path d={beak} className="fill-logo-beak stroke-logo-beak" />
      {bird.map(({ d, at }) => (
        <path key={d} d={d} transform={at} />
      ))}
    </g>
  );
}

/** The logo of the installation, for the theme that it stands in. */
export function Logo({
  src,
  srcDark,
  label,
  shape = 'raven',
  small = false,
  className,
}: LogoProps) {
  const size = cn('h-control w-auto max-w-full shrink-0', className);
  if (src) {
    if (!srcDark || srcDark === src) return <img src={src} alt={label ?? ''} className={size} />;
    return (
      <>
        <img src={src} alt={label ?? ''} className={cn(size, '[display:var(--only-light)]')} />
        <img src={srcDark} alt={label ?? ''} className={cn(size, '[display:var(--only-dark)]')} />
      </>
    );
  }
  const says = label ? ({ role: 'img', 'aria-label': label } as const) : { 'aria-hidden': true };
  if (shape === 'raven') {
    return (
      <svg {...says} viewBox="0 0 430 430" className={size}>
        <Raven width={small ? line.small : line.usual} />
      </svg>
    );
  }
  return (
    <svg {...says} viewBox="0 0 688 240" className={size}>
      <g transform="scale(0.5581395348837209)">
        <Raven width={line.usual} />
      </g>
      <g
        className="fill-logo-line"
        transform="translate(258 180) scale(0.0927734375 -0.0927734375)"
      >
        {letters.map(({ d, at }) => (
          <path key={at} d={d} transform={at} />
        ))}
      </g>
    </svg>
  );
}
