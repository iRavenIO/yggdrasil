// A template filled with sample values, taken apart into the texts that a reader of the mail sees.
const VARIABLE = /\{\{([A-Za-z0-9_]+)\}\}/g;

const entities: Record<string, string> = {
  '<': '&lt;',
  '>': '&gt;',
  '&': '&amp;',
  "'": '&#39;',
  '"': '&#34;',
};

export const fill = (text: string, values: Record<string, string>, html = false) =>
  text.replace(VARIABLE, (_, name: string) => {
    const value = values[name] ?? '';
    return html ? value.replace(/[<>&'"]/g, (one) => entities[one] ?? one) : value;
  });

export interface Piece {
  kind: 'title' | 'text' | 'quiet' | 'link' | 'button';
  text: string;
}

/**
 * What the mail says, in its order. Only text leaves the template: no element, attribute, address or
 * style of it reaches the page, so nothing of it can run, load or open.
 */
export function pieces(html: string): Piece[] {
  // A parsed document is inert: nothing of it runs or is asked for.
  const page = new DOMParser().parseFromString(html, 'text/html');
  for (const one of page.querySelectorAll('script, style, iframe, template, noscript'))
    one.remove();
  return [...page.querySelectorAll('h1, p, td.a, tr.r:not(.v--)')]
    .map((one): Piece => {
      const kind = one.matches('h1')
        ? 'title'
        : one.matches('td')
          ? 'button'
          : one.querySelector('a')
            ? 'link'
            : one.matches('.m')
              ? 'quiet'
              : 'text';
      return { kind, text: (one.textContent ?? '').replace(/\s+/g, ' ').trim() };
    })
    .filter((one) => one.text !== '');
}
