// Which products do not answer: the last request to one failed by
// the network or with 502, 503 or 504. Its next success clears it.

const products = ['heimdall', 'odin', 'huginn', 'saga', 'muninn'] as const;
export type Product = (typeof products)[number];

let down: readonly Product[] = [];
const listeners = new Set<() => void>();

export const downProducts = () => down;

export function watchProducts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(next: readonly Product[]) {
  down = next;
  listeners.forEach((listener) => listener());
}

export function report(path: string, answers: boolean): void {
  const product = products.find((name) => path.startsWith(`/${name}/`));
  if (!product || down.includes(product) !== answers) return;
  change(answers ? down.filter((name) => name !== product) : [...down, product]);
}

export function forget(): void {
  if (down.length > 0) change([]);
}
