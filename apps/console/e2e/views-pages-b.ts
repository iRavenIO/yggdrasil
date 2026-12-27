// The pictures of the installer, the settings and the data pages, taken by before.spec.ts.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

interface Helpers {
  /** The answers of an installer that stands at a step. */
  installing: (step?: string) => Record<string, unknown>;
}

const press = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).click();
  // The pointer goes away: a picture shows a button at rest.
  await page.mouse.move(700, 10);
};
const address = '/odin/v1/install/check-address';

export const pagesB = ({ installing }: Helpers) => [
  {
    no: 'I07',
    name: 'installer-address-passed',
    path: '/',
    with: { ...installing('key_service'), [address]: { ok: true } },
    bare: true,
    opens: async (page: Page) => {
      await press(page, 'Back');
      await expect(page.getByText('It works')).toBeVisible();
    },
  },
  {
    no: 'I07',
    name: 'installer-address-failed',
    path: '/',
    with: installing('base_address'),
    refuses: address,
    bare: true,
    opens: async (page: Page) => {
      await press(page, 'Test');
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    no: 'I15',
    name: 'installer-done-with-a-rest',
    path: '/',
    with: installing('first_provider'),
    bare: true,
  },
  {
    no: 'C147',
    name: 'event-with-data',
    path: '/events',
    with: {
      '/odin/v1/events': {
        events: [
          {
            id: 'evt_1',
            at: '2026-12-24T08:42:00Z',
            type: 'huginn.catalogue.changed',
            product: 'huginn',
            actor: { kind: 'member', id: 'usr_1' },
            subject: { kind: 'model', id: 'mdl_1' },
            data: {
              name: 'parcels-large',
              provider: 'prv_1',
              context_tokens: 128_000,
              price_in: '0.40',
              price_out: '1.60',
              enabled: true,
              note: 'The price of the provider changed on the first of the month.',
            },
          },
        ],
        next_cursor: null,
      },
    },
    opens: async (page: Page) => {
      await page.getByText('huginn.catalogue.changed').click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
];
