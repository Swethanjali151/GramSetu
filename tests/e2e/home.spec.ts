import { expect, test } from '@playwright/test';

test('home page displays prototype banner, language switcher, report CTA, and track box', async ({
  page,
}) => {
  await page.goto('/');

  await expect(
    page.getByText('Independent prototype. Not an official government portal.'),
  ).toBeVisible();
  await expect(
    page
      .locator('#main-content')
      .getByRole('link', { name: /Report a Problem/i })
      .first(),
  ).toBeVisible();
  await expect(page.getByLabel('Enter Complaint ID')).toBeVisible();
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'हिन्दी' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'తెలుగు' })).toBeVisible();
});
