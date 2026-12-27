// Weights of a split are whole numbers that sum to 100. Integers only.

/** Shares `total` in proportion to `parts`; the units left over go to the largest remainders. */
function share(parts: number[], total: number): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  const of = sum > 0 ? parts : parts.map(() => 1);
  const whole = sum > 0 ? sum : parts.length;
  const out = of.map((part) => Math.floor((part * total) / whole));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = of
    .map((part, index) => ({ index, rest: (part * total) % whole }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    out[index]! += 1;
    left -= 1;
  }
  return out;
}

export function normalize(weights: number[]): number[] {
  if (weights.reduce((a, b) => a + b, 0) === 100) return weights;
  return share(weights, 100);
}

/** Sets one weight and scales the others so that the sum stays 100. */
export function rebalance(weights: number[], moved: number, to: number): number[] {
  if (weights.length === 1) return [100];
  const value = Math.min(100, Math.max(0, Math.round(to)));
  const others = share(
    weights.filter((_, index) => index !== moved),
    100 - value,
  );
  others.splice(moved, 0, value);
  return others;
}
