// The views of People, Keys and apps, Rules and guards that before.spec.ts takes pictures of.
import { expect, type Page } from '@playwright/test';

interface View {
  no: string;
  name: string;
  path: string;
  opens?: (page: Page) => Promise<void>;
}

/** The helper gives the time so many hours ago. */
export function accessViews(ago: (hours: number) => string): View[] {
  const pastCalls = {
    from: '2026-12-21T10:00:00Z',
    to: '2026-12-23T10:00:00Z',
    in_range: 2412,
    not_reached: 2290,
    looked: 100,
    tried: 236,
    stopped: null,
    would: { refuse: 5, mask: 36, flag: 0, change: 0 },
    already_masked: 12,
    not_applied: 4,
    not_tried: { not_kept: 31, cut: 2, no_answer: 9 },
    traces_not_read: { too_large: 1 },
    calls: Array.from({ length: 6 }, (_, n) => ({
      trace: `trc_01JFX${n}`,
      call: `cal_01JFX${n}`,
      at: ago(1 + n),
      effect: n === 4 ? 'refuse' : 'mask',
      detector: n % 3 ? 'email' : 'regex',
    })),
    touched: { users: 2, ids: ['usr_1', 'usr_9'], without_user: 3 },
  };
  return [
    {
      no: 'C99',
      name: 'choice-of-keys',
      path: '/members',
      opens: async (page) => {
        await page
          .getByRole('combobox', { name: /^Role of/ })
          .first()
          .click();
        await page.getByRole('option', { name: 'Reader' }).click();
        await expect(page.getByRole('dialog').getByRole('group')).toBeVisible();
      },
    },
    {
      no: 'C107',
      name: 'on-past-calls',
      path: '/guards/grd_1/edit',
      opens: async (page) => {
        await page.route('**/try-past', (one) => one.fulfill({ json: pastCalls }));
        await page.getByRole('button', { name: 'Try the guard on past calls' }).click();
        const found = page.getByRole('region', { name: 'On past calls' }).getByRole('listitem');
        await expect(found.first()).toBeVisible();
        await found.last().scrollIntoViewIfNeeded();
      },
    },
  ];
}
