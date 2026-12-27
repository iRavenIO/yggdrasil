// @vitest-environment jsdom
// The figures beside the cost chart: each says its own amount.
import { StackedBar } from '@iraven/odin-ui';
import { render } from '@testing-library/react';
import { expect, test } from 'vitest';

import { dollarsShort } from './amounts';

const unit = { K: 1e3, M: 1e6, B: 1e9 };
const read = (text: string) => {
  const [, sign, size, letter] = /^(-?)\$([\d.,]+)([KMB]?)$/.exec(text)!;
  const times = letter ? unit[letter as keyof typeof unit] : 1;
  return Number(`${sign}${size!.replaceAll(',', '')}`) * times;
};

test('no two are alike and all are one step apart, from one credit to the largest amount', () => {
  for (let ten = 1; ten < 1e15; ten *= 10) {
    for (const first of [1, 1.2, 1.8, 2.4, 3, 4.5, 6, 7.5, 9]) {
      const highest = Math.round(first * ten);
      const view = render(
        <StackedBar
          title="Cost"
          series={[{ key: 'a', name: 'A' }]}
          data={[{ label: 'p', values: { a: highest } }]}
          formatAxis={dollarsShort}
        />,
      );
      const said = [...document.querySelectorAll('[data-tick="y"]')].map((t) => t.textContent);
      expect(said.length, `${highest}`).toBeGreaterThan(1);
      const steps = said.map(read).map((amount, at, all) => amount - (all[at - 1] ?? 0));
      for (const step of steps.slice(1)) {
        expect(step / steps[1]!, `${highest}: ${said.join(' ')}`).toBeCloseTo(1, 6);
      }
      // The highest figure holds the highest value.
      expect(read(said.at(-1)!) * 1e6, `${highest}: ${said.join(' ')}`).toBeGreaterThanOrEqual(
        highest * 0.999,
      );
      view.unmount();
    }
  }
});
