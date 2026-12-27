// jsdom lays nothing out, so this looks for what would cut a long word: a class that hides,
// shortens or refuses to wrap it, or a fixed height around it.
const cutting =
  /(^|\s)(truncate|text-ellipsis|whitespace-nowrap|text-nowrap|overflow-(x-|y-)?(hidden|clip)|line-clamp-\S+|h-control|h-row|h-\d+)(?=\s|$)/;

export function cutBy(root: Element): string[] {
  const found: string[] = [];
  for (const element of root.querySelectorAll('*')) {
    // What says of itself that its whole text is one press away may be cut.
    if (element.closest('.sr-only, svg, [data-whole]') || !element.textContent?.trim()) continue;
    const match = cutting.exec(element.getAttribute('class') ?? '');
    if (match) found.push(`${element.tagName.toLowerCase()}: ${match[2]}`);
  }
  return found;
}
