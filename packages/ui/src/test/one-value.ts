// cn() only joins: of two classes that set the same thing, the order in the style sheet decides and not
// the order in the code. So one element has one class for each of these.
const sizes = /^text-(small|code|body|field|lead|dialog|name|page|number)$/;
const notColour =
  /^(?:text-(?:start|center|end|wrap|balance)|border(?:-[tbsexy])?(?:-[02])?|border-(?:dashed|separate|collapse|spacing-0)|bg-clip.*)$/;
const kinds: [string, (one: string) => boolean][] = [
  ['ground', (one) => /^bg-/.test(one)],
  ['size of text', (one) => sizes.test(one)],
  ['colour of text', (one) => /^text-/.test(one) && !sizes.test(one) && !notColour.test(one)],
  ['weight', (one) => /^font-(regular|medium|semibold|bold)$/.test(one)],
  ['colour of the line', (one) => /^border-(?![tbsexy]-)/.test(one) && !notColour.test(one)],
  ['radius', (one) => /^rounded(?!-[tbse]{1,2}-)/.test(one)],
  ['space at the sides', (one) => /^px-/.test(one)],
  ['space above and below', (one) => /^py-/.test(one)],
  ['way of placing', (one) => /^(flex|inline-flex|grid|block|inline-block|hidden)$/.test(one)],
];

export function twice(root: ParentNode): string[] {
  const found = new Set<string>();
  for (const element of root.querySelectorAll('[class]')) {
    // A class with ! is meant to win; one with a condition stands beside the usual one.
    const classes = new Set(
      element
        .getAttribute('class')!
        .split(/\s+/)
        .filter((one) => !one.includes(':') && !one.endsWith('!')),
    );
    for (const [kind, is] of kinds) {
      const same = [...classes].filter(is);
      if (same.length > 1)
        found.add(`${element.tagName.toLowerCase()}, ${kind}: ${same.join(' ')}`);
    }
  }
  return [...found];
}
