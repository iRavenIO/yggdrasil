// @vitest-environment jsdom
// Every story of the package, in both themes, through axe. A new *.stories.tsx is found by itself.
import { composeStories } from '@storybook/react-vite';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import type { ComponentType } from 'react';
import { describe, expect, it } from 'vitest';
import { cutBy } from './not-cut';
import { mainButtons } from './one-main';
import { twice } from './one-value';

type Module = Parameters<typeof composeStories>[0];

const files = import.meta.glob<Module>('../**/*.stories.tsx', { eager: true });

// theme.stories.tsx shows the tokens; it is not a component and theme.test.tsx covers it.
const components = Object.entries(files).filter(([file]) => !file.endsWith('/theme.stories.tsx'));

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, {
    rules: {
      // jsdom computes no colours; the contrast of the tokens is tested in theme.test.tsx.
      'color-contrast': { enabled: false },
      // A story is a piece of a page and has no landmarks.
      region: { enabled: false },
    },
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
}

it('finds stories', () => {
  expect(components.length).toBeGreaterThan(0);
});

describe.each(components)('%s', (_file, module) => {
  const stories = Object.entries(composeStories(module)) as [string, ComponentType][];

  it('has a story with a long German label', () => {
    expect(stories.map(([name]) => name)).toContain('German');
  });

  describe.each(['light', 'dark'])('%s', (theme) => {
    it.each(stories)('%s', async (name, Story) => {
      // On the root, so that what is shown in a portal has the theme too.
      document.documentElement.dataset.theme = theme;
      render(<Story />);
      expect(await violations()).toEqual([]);
      expect(mainButtons(document.body).length).toBeLessThanOrEqual(1);
      expect(twice(document.body)).toEqual([]);
      if (name === 'German') expect(cutBy(document.body)).toEqual([]);
    });
  });
});
