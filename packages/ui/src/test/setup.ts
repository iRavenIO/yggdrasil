// Runs before every test file. It acts only where there is a DOM.
import { afterEach } from 'vitest';

if (typeof window !== 'undefined') {
  const { cleanup, configure } = await import('@testing-library/react');
  afterEach(cleanup);
  // How long findBy and waitFor look before they give up: long, since a busy machine is no failure.
  configure({ asyncUtilTimeout: 30_000 });
  // jsdom has no layout; Radix asks for these.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  // jsdom lays nothing out. A virtual list shows the rows that fit its box, so that is given one.
  for (const [side, size] of [
    ['clientHeight', 480],
    ['clientWidth', 640],
    ['offsetHeight', 480],
    ['offsetWidth', 640],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, side, {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute('data-virtual') ? size : 0;
      },
    });
  }
}
