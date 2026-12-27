// The whole installer against a real, fresh installation (README.md says how to name it).
import { expect, test } from '@playwright/test';

const env = (name: string) => process.env[name] ?? '';

test('a fresh installation is set up and opens the console', async ({ page }) => {
  const password = 'correct horse battery';
  await page.goto(`${env('ODIN_BASE_URL')}/console/`);
  await page.getByLabel('Setup code').fill(env('ODIN_SETUP_CODE'));
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByLabel('Display name').fill('Owner');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create the owner' }).click();

  // Heimdall's sign-in page. The form before it has fields of the same names, so wait for the page.
  await expect(page).toHaveURL(/\/signin/);
  await page.getByLabel(/email/i).fill('owner@example.com');
  // The address comes first, the password on the page after it.
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  const step = (name: string) =>
    expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();

  await step('Can people reach Odin here?');
  await press('Test');
  await expect(page.getByText(/^The test passed\./)).toBeVisible();
  await press('Go on');
  await step('Is the key service kept safe?');
  await press('Test');
  await page.getByLabel('I have read this warning').check();
  await press('Save and go on');
  // The development stack gives the stores to the deployment, so their steps are set already.
  await step('Where should files be kept?');
  await press('Go on');
  await step('Where should traces be kept?');
  await press('Go on');
  await step('What should be kept of each call?');
  // The locked file sets saga.capture so there is nothing to choose.
  await press('Go on');
  await step('Which server sends the mail?');
  await press('Do this later');
  await step('How should Odin look to people?');
  await press('Save and go on');
  await step('Which provider answers the first call?');
  await press('Go on');
  await step('Ready to open the console?');
  await press('Finish');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});
