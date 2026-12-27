// Names, texts and sizes that strangers wrote, made fit to be shown, saved under or put into a
// statement. Everything goes through here before it is drawn.

// Signs that show nothing, or turn or hide what stands beside them. The two joiners belong to the
// spelling of Persian and of Indic scripts, and to emoji.
const hidden = /[\p{Cc}\p{Zl}\p{Zp}]|(?![\u200C\u200D])\p{Cf}/gu;

const code = (sign: string) =>
  `[U+${sign.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`;

/** The text with every hidden sign written out. `lines` leaves tabs and the ends of lines. */
export const plain = (text: string, lines = false) =>
  text.replace(hidden, (sign) => (lines && /[\t\n\r]/.test(sign) ? sign : code(sign)));

/** At most so many characters, never half of one. */
function first(text: string, most: number): string {
  if (text.length <= most) return text;
  const last = text.charCodeAt(most - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? most - 1 : most);
}

export const cut = (text: string, most: number) =>
  text.length <= most ? text : `${first(text, most)}…`;

/** A name on the page: hidden signs written out, and not longer than a line or two. */
export const named = (text: string, most = 120) => cut(plain(text), most);

// Names that Windows keeps for devices, with any ending.
const device = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
const longest = 150;

/** The name a file is saved under: the last part of its path without anything a system reads. */
export function fileName(path: string, id: string): string {
  const name = path
    .slice(path.lastIndexOf('/') + 1)
    .replace(hidden, '')
    .replace(/[\\:|"<>?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (!name) return id;
  const safe = device.test(name) ? `_${name}` : name;
  const ending = /[^.](\.[^.]{1,20})$/.exec(safe)?.[1] ?? '';
  return safe.length <= longest ? safe : first(safe, longest - ending.length) + ending;
}

/** A name inside a statement of SQLite. */
export const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** The folder a prefix ends in: "no" in "notes/no" is the beginning of a name. */
export const folderOf = (prefix: string) => prefix.slice(0, prefix.lastIndexOf('/') + 1);

/** A path as a row of a place shows it: the next folder, what is between, and the name. */
export function split(path: string, prefix: string) {
  const at = path.startsWith(prefix) ? folderOf(prefix) : '';
  const rest = path.slice(at.length);
  const next = rest.indexOf('/') + 1;
  const last = rest.lastIndexOf('/') + 1;
  return {
    folder: rest.slice(0, next),
    between: rest.slice(next, last),
    name: rest.slice(last),
    /** The prefix that opens the folder. */
    opens: next ? at + rest.slice(0, next) : '',
  };
}

const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];

export function bytes(size: number, language: string): string {
  const step = size < 1000 ? 0 : Math.min(4, Math.floor(Math.log10(size) / 3));
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: units[step]!,
    unitDisplay: step ? 'short' : 'long',
    maximumFractionDigits: 1,
  }).format(size / 1000 ** step);
}
