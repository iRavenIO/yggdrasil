// The input of a colour, with the colour that is typed inside it.
import { Input } from '@iraven/odin-ui';
import type { InputProps } from '@iraven/odin-ui';

const HEX = /^#[0-9a-fA-F]{6}$/;

export function Swatch({ colour, ...rest }: InputProps & { colour?: string | undefined }) {
  // Without a colour it is a plain input. With one the shape stays, or typing would lose the focus.
  if (colour === undefined) return <Input {...rest} />;
  return (
    <div className="relative min-w-0">
      <Input {...rest} className={`ps-6 ${rest.className ?? ''}`} />
      <span
        aria-hidden
        // An empty box would look like something to tick.
        hidden={!HEX.test(colour)}
        style={{ backgroundColor: colour }}
        className="absolute inset-y-0 start-2 my-auto size-4 rounded-tick border border-line-control"
      />
    </div>
  );
}
