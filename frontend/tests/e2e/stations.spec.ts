import { test, expect } from '@playwright/test';

// Skipping until routes are wired in Vite app
test.describe.skip('Stations E2E (happy paths)', () => {
  test('Station 1 loads', async ({ page }) => {
    await page.goto('/station/1');
    await expect(page.getByText(/Station 1/i)).toBeVisible();
  });

  test('Station 2 loads', async ({ page }) => {
    await page.goto('/station/2');
    await expect(page.getByText(/Station 2/i)).toBeVisible();
  });

  test('Station 3 loads', async ({ page }) => {
    await page.goto('/station/3');
    await expect(page.getByText(/Station 3/i)).toBeVisible();
  });

  test('Station 4 loads', async ({ page }) => {
    await page.goto('/station/4');
    await expect(page.getByText(/Station 4/i)).toBeVisible();
  });
});
